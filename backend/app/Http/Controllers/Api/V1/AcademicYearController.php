<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AcademicTerm;
use App\Models\AcademicYear;
use App\Models\GradingScale;
use App\Models\SchoolClass;
use App\Models\Stream;
use App\Models\Student;
use App\Models\Subject;
use App\Services\AuditService;
use App\Support\ApiResponse;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AcademicYearController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly AuditService $audit) {}

    public function index(): JsonResponse
    {
        $years = AcademicYear::query()
            ->with(['terms' => fn ($q) => $q->orderBy('term_number')])
            ->withCount('students')
            ->orderByDesc('is_current')
            ->orderByDesc('start_date')
            ->get();

        return $this->successResponse($years, 'Academic years retrieved.');
    }

    public function structure(): JsonResponse
    {
        $years = AcademicYear::query()
            ->with(['terms' => fn ($q) => $q->orderBy('term_number')])
            ->withCount('students')
            ->orderByDesc('is_current')
            ->orderByDesc('start_date')
            ->get();

        $currentYear = $years->firstWhere('is_current', true) ?? $years->first();
        $currentTerm = AcademicTerm::query()
            ->with('academicYear:id,name')
            ->where('is_current', true)
            ->first()
            ?? ($currentYear ? $currentYear->terms->first() : null);

        $classes = SchoolClass::query()
            ->with(['streams' => fn ($q) => $q->withCount('students')->orderBy('name')])
            ->withCount(['streams', 'students'])
            ->orderBy('level')
            ->orderBy('name')
            ->get();

        $defaultGradingScale = GradingScale::query()
            ->with('bands')
            ->where('is_default', true)
            ->first()
            ?? GradingScale::query()->with('bands')->first();

        $totalStudents = Student::query()->count();
        $attachedStudents = Student::query()->whereNotNull('academic_year_id')->count();

        return $this->successResponse([
            'current_academic_year' => $currentYear,
            'current_term' => $currentTerm,
            'academic_years' => $years,
            'classes' => $classes,
            'default_grading_scale' => $defaultGradingScale,
            'summary' => [
                'academic_years_count' => $years->count(),
                'terms_per_year' => 3,
                'classes_count' => $classes->count(),
                'streams_count' => Stream::query()->count(),
                'subjects_count' => Subject::query()->count(),
                'core_subjects_count' => Subject::query()->where('is_compulsory', true)->count(),
                'students_total' => $totalStudents,
                'students_attached_to_year' => $attachedStudents,
                'students_unassigned_year' => max(0, $totalStudents - $attachedStudents),
            ],
        ], 'Academic structure retrieved.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:50', 'unique:academic_years,name'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after:start_date'],
            'is_current' => ['nullable', 'boolean'],
            'status' => ['nullable', 'in:active,completed,archived'],
            'terms' => ['nullable', 'array', 'size:3'],
            'terms.*.term_number' => ['required_with:terms', 'integer', 'in:1,2,3'],
            'terms.*.start_date' => ['required_with:terms', 'date'],
            'terms.*.end_date' => ['required_with:terms', 'date', 'after:terms.*.start_date'],
        ]);

        $year = DB::transaction(function () use ($validated): AcademicYear {
            $hasExistingCurrent = AcademicYear::query()->where('is_current', true)->exists();
            $shouldBeCurrent = ! empty($validated['is_current']) || ! $hasExistingCurrent;

            if ($shouldBeCurrent) {
                AcademicYear::query()->update(['is_current' => false]);
            }

            $created = AcademicYear::query()->create([
                'name' => trim($validated['name']),
                'start_date' => $validated['start_date'],
                'end_date' => $validated['end_date'],
                'is_current' => $shouldBeCurrent,
                'status' => $validated['status'] ?? 'active',
            ]);

            // Always provision the 3 canonical terms: First Term, Second Term, Third Term
            $termSchedule = $this->buildThreeTermSchedule(
                $validated['start_date'],
                $validated['end_date'],
                $validated['terms'] ?? null
            );

            $hasCurrentTerm = AcademicTerm::query()->where('is_current', true)->exists();
            if ($shouldBeCurrent) {
                AcademicTerm::query()->update(['is_current' => false]);
            }

            foreach ($termSchedule as $termRow) {
                $created->terms()->create([
                    'term_number' => $termRow['term_number'],
                    'name' => AcademicTerm::canonicalName($termRow['term_number']),
                    'start_date' => $termRow['start_date'],
                    'end_date' => $termRow['end_date'],
                    'is_current' => ($shouldBeCurrent || ! $hasCurrentTerm) && $termRow['term_number'] === 1,
                ]);
            }

            $this->audit->log('academic_year.created', $created, null, $created->toArray());

            return $created;
        });

        return $this->successResponse(
            $year->load(['terms' => fn ($q) => $q->orderBy('term_number')])->loadCount('students'),
            'Academic year created with First Term, Second Term, and Third Term.',
            201
        );
    }

    public function show(AcademicYear $academicYear): JsonResponse
    {
        return $this->successResponse(
            $academicYear->load(['terms' => fn ($q) => $q->orderBy('term_number')])->loadCount('students')
        );
    }

    public function update(Request $request, AcademicYear $academicYear): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:50', 'unique:academic_years,name,'.$academicYear->id],
            'start_date' => ['sometimes', 'required', 'date'],
            'end_date' => ['sometimes', 'required', 'date', 'after:start_date'],
            'is_current' => ['nullable', 'boolean'],
            'status' => ['sometimes', 'in:active,completed,archived'],
        ]);

        DB::transaction(function () use ($academicYear, $validated): void {
            if (! empty($validated['is_current'])) {
                AcademicYear::query()->whereKeyNot($academicYear->id)->update(['is_current' => false]);
            }
            $academicYear->update($validated);
        });

        return $this->successResponse(
            $academicYear->fresh(['terms' => fn ($q) => $q->orderBy('term_number')])->loadCount('students'),
            'Academic year updated.'
        );
    }

    public function setCurrent(AcademicYear $academicYear): JsonResponse
    {
        DB::transaction(function () use ($academicYear): void {
            AcademicYear::query()->update(['is_current' => false]);
            $academicYear->update(['is_current' => true, 'status' => 'active']);

            $hasCurrentInYear = $academicYear->terms()->where('is_current', true)->exists();
            if (! $hasCurrentInYear) {
                AcademicTerm::query()->update(['is_current' => false]);
                $firstTerm = $academicYear->terms()->orderBy('term_number')->first();
                $firstTerm?->update(['is_current' => true]);
            }
        });

        return $this->successResponse(
            $academicYear->fresh(['terms' => fn ($q) => $q->orderBy('term_number')])->loadCount('students'),
            'Current academic year updated.'
        );
    }

    public function assignStudents(Request $request, AcademicYear $academicYear): JsonResponse
    {
        $validated = $request->validate([
            'scope' => ['required', 'in:unassigned,class,all_active,selected'],
            'class_id' => ['required_if:scope,class', 'nullable', 'integer', 'exists:classes,id'],
            'student_ids' => ['required_if:scope,selected', 'nullable', 'array', 'min:1'],
            'student_ids.*' => ['integer', 'exists:students,id'],
        ]);

        $query = Student::query();

        switch ($validated['scope']) {
            case 'unassigned':
                $query->whereNull('academic_year_id');
                break;
            case 'class':
                $query->whereHas('stream', fn ($q) => $q->where('class_id', $validated['class_id']));
                break;
            case 'all_active':
                $query->where('status', 'active');
                break;
            case 'selected':
                $query->whereIn('id', $validated['student_ids']);
                break;
        }

        $updatedCount = $query->update([
            'academic_year_id' => $academicYear->id,
            'updated_at' => now(),
        ]);

        return $this->successResponse([
            'academic_year_id' => $academicYear->id,
            'academic_year_name' => $academicYear->name,
            'updated_count' => $updatedCount,
        ], "Attached {$updatedCount} student(s) to academic year {$academicYear->name}.");
    }

    public function destroy(AcademicYear $academicYear): JsonResponse
    {
        if (AcademicYear::query()->count() <= 1) {
            return $this->errorResponse('At least one academic year must remain configured.', 422);
        }

        $wasCurrent = $academicYear->is_current;

        DB::transaction(function () use ($academicYear, $wasCurrent): void {
            $academicYear->delete();

            if ($wasCurrent) {
                $fallback = AcademicYear::query()->orderByDesc('start_date')->first();
                if ($fallback) {
                    $fallback->update(['is_current' => true]);
                    $firstTerm = $fallback->terms()->orderBy('term_number')->first();
                    $firstTerm?->update(['is_current' => true]);
                }
            }
        });

        return $this->successResponse(null, 'Academic year deleted.');
    }

    /**
     * Builds the 3 canonical terms (First Term, Second Term, Third Term) evenly spanning the year
     * unless explicit term dates are provided.
     *
     * @param  array<int, array<string, mixed>>|null  $customTerms
     * @return array<int, array{term_number: int, start_date: string, end_date: string}>
     */
    private function buildThreeTermSchedule(string $yearStart, string $yearEnd, ?array $customTerms = null): array
    {
        if (is_array($customTerms) && count($customTerms) === 3) {
            $byNumber = [];
            foreach ($customTerms as $term) {
                $num = (int) $term['term_number'];
                $byNumber[$num] = [
                    'term_number' => $num,
                    'start_date' => (string) $term['start_date'],
                    'end_date' => (string) $term['end_date'],
                ];
            }
            if (isset($byNumber[1], $byNumber[2], $byNumber[3])) {
                return [$byNumber[1], $byNumber[2], $byNumber[3]];
            }
        }

        $start = Carbon::parse($yearStart);
        $end = Carbon::parse($yearEnd);
        $totalDays = max(30, $start->diffInDays($end));
        $slice = (int) floor($totalDays / 3);

        $t1Start = $start->copy();
        $t1End = $start->copy()->addDays(max(7, $slice - 1));

        $t2Start = $t1End->copy()->addDay();
        $t2End = $t2Start->copy()->addDays(max(7, $slice - 1));

        $t3Start = $t2End->copy()->addDay();
        $t3End = $end->greaterThan($t3Start) ? $end->copy() : $t3Start->copy()->addDays(7);

        return [
            ['term_number' => 1, 'start_date' => $t1Start->toDateString(), 'end_date' => $t1End->toDateString()],
            ['term_number' => 2, 'start_date' => $t2Start->toDateString(), 'end_date' => $t2End->toDateString()],
            ['term_number' => 3, 'start_date' => $t3Start->toDateString(), 'end_date' => $t3End->toDateString()],
        ];
    }
}
