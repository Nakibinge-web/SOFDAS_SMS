<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreTimetableEntryRequest;
use App\Http\Resources\TimetableEntryResource;
use App\Models\AcademicTerm;
use App\Models\AcademicYear;
use App\Models\Role;
use App\Models\SchoolClass;
use App\Models\Stream;
use App\Models\Teacher;
use App\Models\TimetableDay;
use App\Models\TimetableEntry;
use App\Models\TimetablePeriod;
use App\Services\TimetableService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TimetableController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly TimetableService $timetableService) {}

    public function config(): JsonResponse
    {
        $days = $this->timetableService->listDays(false);
        $periods = $this->timetableService->listPeriods();
        $currentYear = AcademicYear::current();
        $currentTerm = AcademicTerm::current();

        return $this->successResponse([
            'days' => $days->values()->all(),
            'active_days' => $days->where('is_active', true)->values()->all(),
            'periods' => $periods->values()->all(),
            'current_academic_year' => $currentYear ? $currentYear->only(['id', 'name', 'start_date', 'end_date', 'is_current']) : null,
            'current_term' => $currentTerm ? $currentTerm->only(['id', 'academic_year_id', 'term_number', 'name', 'start_date', 'end_date', 'is_current']) : null,
        ], 'Timetable configuration retrieved.');
    }

    public function days(Request $request): JsonResponse
    {
        $activeOnly = filter_var($request->query('active_only', false), FILTER_VALIDATE_BOOLEAN);

        return $this->successResponse(
            $this->timetableService->listDays($activeOnly)->values()->all(),
            'School days retrieved.'
        );
    }

    public function syncDays(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'days' => ['required', 'array', 'min:1'],
            'days.*.day_of_week' => ['required', 'integer', 'between:1,7'],
            'days.*.name' => ['sometimes', 'string', 'max:20'],
            'days.*.short_name' => ['sometimes', 'string', 'max:10'],
            'days.*.is_active' => ['required', 'boolean'],
            'days.*.sort_order' => ['sometimes', 'integer', 'between:1,7'],
        ]);

        $updated = $this->timetableService->syncDays($validated['days']);

        return $this->successResponse($updated->values()->all(), 'School days updated.');
    }

    public function updateDay(Request $request, TimetableDay $day): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:20'],
            'short_name' => ['sometimes', 'string', 'max:10'],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'between:1,7'],
        ]);

        $updated = $this->timetableService->updateDay($day, $validated);

        return $this->successResponse($updated, 'School day updated.');
    }

    public function periods(): JsonResponse
    {
        return $this->successResponse(
            $this->timetableService->listPeriods()->values()->all(),
            'Timetable periods retrieved.'
        );
    }

    public function storePeriod(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:60'],
            'start_time' => ['required', 'regex:/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/'],
            'end_time' => ['required', 'regex:/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/', 'after:start_time'],
            'sort_order' => ['nullable', 'integer', 'min:1'],
            'is_break' => ['nullable', 'boolean'],
        ]);

        $period = $this->timetableService->createPeriod($validated);

        return $this->successResponse($period, 'Timetable period created.', 201);
    }

    public function updatePeriod(Request $request, TimetablePeriod $period): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:60'],
            'start_time' => ['sometimes', 'required', 'regex:/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/'],
            'end_time' => ['sometimes', 'required', 'regex:/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/'],
            'sort_order' => ['sometimes', 'integer', 'min:1'],
            'is_break' => ['sometimes', 'boolean'],
        ]);

        $updated = $this->timetableService->updatePeriod($period, $validated);

        return $this->successResponse($updated, 'Timetable period updated.');
    }

    public function deletePeriod(TimetablePeriod $period): JsonResponse
    {
        $this->timetableService->deletePeriod($period);

        return $this->successResponse(null, 'Timetable period deleted.');
    }

    public function checkConflicts(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'academic_year_id' => ['required', 'integer', 'exists:academic_years,id'],
            'academic_term_id' => ['nullable', 'integer', 'exists:academic_terms,id'],
            'school_class_id' => ['required', 'integer', 'exists:classes,id'],
            'stream_id' => ['nullable', 'integer', 'exists:streams,id'],
            'teacher_id' => ['required', 'integer', 'exists:teachers,id'],
            'period_id' => ['required', 'integer', 'exists:timetable_periods,id'],
            'day_of_week' => ['required', 'integer', 'between:1,7'],
            'ignore_entry_id' => ['nullable', 'integer', 'exists:timetable_entries,id'],
        ]);

        $result = $this->timetableService->checkConflicts(
            $validated,
            isset($validated['ignore_entry_id']) ? (int) $validated['ignore_entry_id'] : null
        );

        return $this->successResponse($result, $result['has_conflicts'] ? 'Conflicts detected.' : 'No conflicts detected.');
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = TimetableEntry::query()
            ->with(['schoolClass', 'stream', 'subject', 'teacher', 'period', 'academicYear', 'academicTerm']);

        if ($user->hasRole(Role::STUDENT) && ! $user->isAdmin()) {
            $student = $user->student()->with('stream')->first();
            $streamId = $student?->stream_id;
            $classId = $student?->stream?->class_id;

            if ($classId) {
                $query->where('school_class_id', $classId)
                    ->where(function ($q) use ($streamId) {
                        if ($streamId) {
                            $q->where('stream_id', $streamId)->orWhereNull('stream_id');
                        } else {
                            $q->whereNull('stream_id');
                        }
                    });
            } else {
                $query->whereRaw('1 = 0');
            }
        } elseif ($user->hasAnyRole([Role::TEACHER, Role::CLASS_TEACHER]) && ! $user->isAdmin() && ! $request->query('class_id') && ! $request->query('teacher_id')) {
            $teacherId = $user->teacher?->id;
            $query->where('teacher_id', $teacherId ?? 0);
        }

        if ($classId = $request->query('class_id')) {
            $query->where('school_class_id', $classId);
        }
        if ($streamId = $request->query('stream_id')) {
            $query->where(function ($q) use ($streamId) {
                $q->where('stream_id', $streamId)->orWhereNull('stream_id');
            });
        }
        if ($teacherId = $request->query('teacher_id')) {
            $query->where('teacher_id', $teacherId);
        }
        if ($subjectId = $request->query('subject_id')) {
            $query->where('subject_id', $subjectId);
        }
        if ($yearId = $request->query('academic_year_id')) {
            $query->where('academic_year_id', $yearId);
        }
        if ($termId = $request->query('academic_term_id')) {
            $query->where(function ($q) use ($termId) {
                $q->where('academic_term_id', $termId)->orWhereNull('academic_term_id');
            });
        }
        if ($day = $request->query('day_of_week')) {
            $query->where('day_of_week', $day);
        }

        $entries = $query->get()
            ->sortBy(fn (TimetableEntry $e) => ($e->day_of_week * 1000) + ($e->period?->sort_order ?? 0))
            ->values();

        return $this->successResponse(
            TimetableEntryResource::collection($entries)->resolve(),
            'Timetable entries retrieved.'
        );
    }

    public function store(StoreTimetableEntryRequest $request): JsonResponse
    {
        $entry = $this->timetableService->createEntry($request->validated());

        return $this->successResponse(
            (new TimetableEntryResource($entry))->resolve(),
            'Timetable entry scheduled.',
            201
        );
    }

    public function bulkStore(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'academic_year_id' => ['required', 'integer', 'exists:academic_years,id'],
            'academic_term_id' => ['nullable', 'integer', 'exists:academic_terms,id'],
            'school_class_id' => ['required', 'integer', 'exists:classes,id'],
            'stream_id' => ['nullable', 'integer', 'exists:streams,id'],
            'entries' => ['required', 'array', 'min:1'],
            'entries.*.subject_id' => ['required', 'integer', 'exists:subjects,id'],
            'entries.*.teacher_id' => ['required', 'integer', 'exists:teachers,id'],
            'entries.*.period_id' => ['required', 'integer', 'exists:timetable_periods,id'],
            'entries.*.day_of_week' => ['required', 'integer', 'between:1,7'],
            'entries.*.room' => ['nullable', 'string', 'max:50'],
            'entries.*.notes' => ['nullable', 'string', 'max:255'],
        ]);

        $created = $this->timetableService->createBulkEntries([
            'academic_year_id' => $validated['academic_year_id'],
            'academic_term_id' => $validated['academic_term_id'] ?? null,
            'school_class_id' => $validated['school_class_id'],
            'stream_id' => $validated['stream_id'] ?? null,
        ], $validated['entries']);

        return $this->successResponse(
            TimetableEntryResource::collection($created)->resolve(),
            $created->count().' timetable slot(s) scheduled.',
            201
        );
    }

    public function update(Request $request, TimetableEntry $timetable): JsonResponse
    {
        $validated = $request->validate([
            'academic_year_id' => ['sometimes', 'integer', 'exists:academic_years,id'],
            'academic_term_id' => ['nullable', 'integer', 'exists:academic_terms,id'],
            'school_class_id' => ['sometimes', 'integer', 'exists:classes,id'],
            'stream_id' => ['nullable', 'integer', 'exists:streams,id'],
            'subject_id' => ['sometimes', 'integer', 'exists:subjects,id'],
            'teacher_id' => ['sometimes', 'integer', 'exists:teachers,id'],
            'period_id' => ['sometimes', 'integer', 'exists:timetable_periods,id'],
            'day_of_week' => ['sometimes', 'integer', 'between:1,7'],
            'room' => ['nullable', 'string', 'max:50'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        $updated = $this->timetableService->updateEntry($timetable, $validated);

        return $this->successResponse(
            (new TimetableEntryResource($updated))->resolve(),
            'Timetable entry updated.'
        );
    }

    public function destroy(TimetableEntry $timetable): JsonResponse
    {
        $this->timetableService->deleteEntry($timetable);

        return $this->successResponse(null, 'Timetable entry removed.');
    }

    public function byClass(SchoolClass $schoolClass, Request $request): JsonResponse
    {
        $schoolClass->load(['streams' => fn ($q) => $q->orderBy('name')]);

        $yearId = $request->query('academic_year_id');
        $termId = $request->query('academic_term_id');
        $streamId = $request->query('stream_id');

        $selectedStream = $streamId
            ? Stream::query()->where('id', $streamId)->where('class_id', $schoolClass->id)->first()
            : null;

        $query = TimetableEntry::query()
            ->with(['schoolClass', 'stream', 'subject', 'teacher', 'period', 'academicYear', 'academicTerm'])
            ->where('school_class_id', $schoolClass->id);

        if ($yearId) {
            $query->where('academic_year_id', $yearId);
        }
        if ($termId) {
            $query->where(function ($q) use ($termId) {
                $q->where('academic_term_id', $termId)->orWhereNull('academic_term_id');
            });
        }
        if ($streamId) {
            $query->where(function ($q) use ($streamId) {
                $q->where('stream_id', $streamId)->orWhereNull('stream_id');
            });
        }

        $entries = $query->get()
            ->sortBy(fn (TimetableEntry $e) => ($e->day_of_week * 1000) + ($e->period?->sort_order ?? 0))
            ->values();

        return $this->successResponse([
            'class' => [
                'id' => $schoolClass->id,
                'name' => $schoolClass->name,
                'code' => $schoolClass->code,
                'streams' => $schoolClass->streams->map(fn (Stream $s) => $s->only(['id', 'name', 'code', 'room']))->values()->all(),
            ],
            'stream' => $selectedStream ? $selectedStream->only(['id', 'name', 'code', 'room']) : null,
            'days' => $this->timetableService->listDays(true)->values()->all(),
            'periods' => $this->timetableService->listPeriods()->values()->all(),
            'entries' => TimetableEntryResource::collection($entries)->resolve(),
            'summary' => $this->timetableService->summarizeEntries($entries),
        ], 'Class timetable retrieved.');
    }

    public function byTeacher(Teacher $teacher, Request $request): JsonResponse
    {
        $teacher->load(['subjects', 'streams.schoolClass']);

        $yearId = $request->query('academic_year_id');
        $termId = $request->query('academic_term_id');

        $query = TimetableEntry::query()
            ->with(['schoolClass', 'stream', 'subject', 'teacher', 'period', 'academicYear', 'academicTerm'])
            ->where('teacher_id', $teacher->id);

        if ($yearId) {
            $query->where('academic_year_id', $yearId);
        }
        if ($termId) {
            $query->where(function ($q) use ($termId) {
                $q->where('academic_term_id', $termId)->orWhereNull('academic_term_id');
            });
        }

        $entries = $query->get()
            ->sortBy(fn (TimetableEntry $e) => ($e->day_of_week * 1000) + ($e->period?->sort_order ?? 0))
            ->values();

        return $this->successResponse([
            'teacher' => [
                'id' => $teacher->id,
                'full_name' => $teacher->full_name,
                'employee_number' => $teacher->employee_number,
                'department' => $teacher->department,
                'specialization' => $teacher->specialization,
                'subjects' => $teacher->subjects->map(fn ($s) => $s->only(['id', 'name', 'code']))->values()->all(),
                'streams' => $teacher->streams->map(fn (Stream $st) => [
                    'id' => $st->id,
                    'name' => $st->name,
                    'class_id' => $st->class_id,
                    'class_name' => $st->schoolClass?->name,
                ])->values()->all(),
            ],
            'days' => $this->timetableService->listDays(true)->values()->all(),
            'periods' => $this->timetableService->listPeriods()->values()->all(),
            'entries' => TimetableEntryResource::collection($entries)->resolve(),
            'summary' => $this->timetableService->summarizeEntries($entries),
        ], 'Teacher timetable retrieved.');
    }
}
