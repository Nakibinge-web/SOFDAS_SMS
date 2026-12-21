<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Examination;
use App\Models\GradingScale;
use App\Services\AuditService;
use App\Services\ExaminationService;
use App\Support\ApiResponse;
use App\Support\Money;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class GradingScaleController extends Controller
{
    use ApiResponse;

    public function __construct(
        private readonly AuditService $audit,
        private readonly ExaminationService $examinationService
    ) {}

    public function index(): JsonResponse
    {
        $scales = GradingScale::query()
            ->with('bands')
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->get();

        return $this->successResponse($scales, 'Grading scales retrieved.');
    }

    public function show(GradingScale $gradingScale): JsonResponse
    {
        return $this->successResponse($gradingScale->load('bands'), 'Grading scale retrieved.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $this->validateScalePayload($request);
        $this->assertBandsAreConsistent($validated['bands']);

        $scale = DB::transaction(function () use ($validated): GradingScale {
            $hasDefault = GradingScale::query()->where('is_default', true)->exists();
            $shouldBeDefault = ! empty($validated['is_default']) || ! $hasDefault;

            if ($shouldBeDefault) {
                GradingScale::query()->update(['is_default' => false]);
            }

            $created = GradingScale::query()->create([
                'name' => trim($validated['name']),
                'is_default' => $shouldBeDefault,
                'description' => ! empty($validated['description']) ? trim((string) $validated['description']) : null,
            ]);

            foreach ($validated['bands'] as $band) {
                $created->bands()->create([
                    'grade' => strtoupper(trim($band['grade'])),
                    'min_score' => Money::normalize($band['min_score']),
                    'max_score' => Money::normalize($band['max_score']),
                    'points' => isset($band['points']) && $band['points'] !== '' ? Money::normalize($band['points']) : null,
                    'remark' => ! empty($band['remark']) ? trim((string) $band['remark']) : null,
                ]);
            }

            $this->audit->log('grading_scale.created', $created, null, $created->load('bands')->toArray());

            return $created->load('bands');
        });

        return $this->successResponse($scale, 'Grading scale created.', 201);
    }

    public function update(Request $request, GradingScale $gradingScale): JsonResponse
    {
        $validated = $this->validateScalePayload($request, $gradingScale->id);
        $this->assertBandsAreConsistent($validated['bands']);

        $updated = DB::transaction(function () use ($gradingScale, $validated): GradingScale {
            $old = $gradingScale->load('bands')->toArray();

            $isDefault = array_key_exists('is_default', $validated)
                ? (bool) $validated['is_default']
                : $gradingScale->is_default;

            if ($isDefault) {
                GradingScale::query()->whereKeyNot($gradingScale->id)->update(['is_default' => false]);
            }

            $gradingScale->update([
                'name' => trim($validated['name']),
                'is_default' => $isDefault,
                'description' => ! empty($validated['description']) ? trim((string) $validated['description']) : null,
            ]);

            $gradingScale->bands()->delete();
            foreach ($validated['bands'] as $band) {
                $gradingScale->bands()->create([
                    'grade' => strtoupper(trim($band['grade'])),
                    'min_score' => Money::normalize($band['min_score']),
                    'max_score' => Money::normalize($band['max_score']),
                    'points' => isset($band['points']) && $band['points'] !== '' ? Money::normalize($band['points']) : null,
                    'remark' => ! empty($band['remark']) ? trim((string) $band['remark']) : null,
                ]);
            }

            $fresh = $gradingScale->fresh('bands');
            $this->audit->log('grading_scale.updated', $fresh, $old, $fresh->toArray());

            return $fresh;
        });

        // Automatically recalculate exam grades for any exams using this grading scale
        Examination::query()
            ->where('grading_scale_id', $updated->id)
            ->get()
            ->each(fn (Examination $exam) => $this->examinationService->recalculateExamGrades($exam));

        return $this->successResponse($updated, 'Grading scale updated.');
    }

    public function setDefault(GradingScale $gradingScale): JsonResponse
    {
        DB::transaction(function () use ($gradingScale): void {
            GradingScale::query()->update(['is_default' => false]);
            $gradingScale->update(['is_default' => true]);
        });

        return $this->successResponse($gradingScale->fresh('bands'), 'Default grading system updated.');
    }

    public function destroy(GradingScale $gradingScale): JsonResponse
    {
        if (GradingScale::query()->count() <= 1) {
            return $this->errorResponse('At least one grading scale must remain configured.', 422);
        }

        $wasDefault = $gradingScale->is_default;

        DB::transaction(function () use ($gradingScale, $wasDefault): void {
            $gradingScale->delete();

            if ($wasDefault) {
                GradingScale::query()->orderBy('id')->first()?->update(['is_default' => true]);
            }
        });

        return $this->successResponse(null, 'Grading scale deleted.');
    }

    public function evaluate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'score' => ['required', 'numeric', 'between:0,100'],
            'grading_scale_id' => ['nullable', 'integer', 'exists:grading_scales,id'],
        ]);

        $scale = ! empty($validated['grading_scale_id'])
            ? GradingScale::query()->with('bands')->find($validated['grading_scale_id'])
            : GradingScale::query()->with('bands')->where('is_default', true)->first()
                ?? GradingScale::query()->with('bands')->first();

        if (! $scale) {
            return $this->errorResponse('No grading scale is configured yet.', 404);
        }

        $score = (float) $validated['score'];
        $matched = null;

        // First try exact range match [min_score, max_score]
        foreach ($scale->bands as $band) {
            if ($score >= (float) $band->min_score && $score <= (float) $band->max_score) {
                $matched = $band;
                break;
            }
        }

        // Fallback for fractional scores between integer boundaries (e.g. 79.6 -> 80)
        if (! $matched) {
            $rounded = (float) round($score);
            foreach ($scale->bands as $band) {
                if ($rounded >= (float) $band->min_score && $rounded <= (float) $band->max_score) {
                    $matched = $band;
                    break;
                }
            }
        }

        return $this->successResponse([
            'score' => $score,
            'grading_scale_id' => $scale->id,
            'grading_scale_name' => $scale->name,
            'grade' => $matched?->grade ?? 'N/A',
            'min_score' => $matched ? (string) $matched->min_score : null,
            'max_score' => $matched ? (string) $matched->max_score : null,
            'points' => $matched && $matched->points !== null ? (string) $matched->points : null,
            'remark' => $matched?->remark ?? 'Unclassified',
        ], 'Score evaluated successfully.');
    }

    /**
     * @return array<string, mixed>
     */
    private function validateScalePayload(Request $request, ?int $ignoreId = null): array
    {
        $uniqueRule = 'unique:grading_scales,name'.($ignoreId ? ",{$ignoreId}" : '');

        return $request->validate([
            'name' => ['required', 'string', 'max:100', $uniqueRule],
            'is_default' => ['nullable', 'boolean'],
            'description' => ['nullable', 'string', 'max:500'],
            'bands' => ['required', 'array', 'min:1'],
            'bands.*.grade' => ['required', 'string', 'max:10'],
            'bands.*.min_score' => ['required', 'numeric', 'between:0,100'],
            'bands.*.max_score' => ['required', 'numeric', 'between:0,100', 'gte:bands.*.min_score'],
            'bands.*.points' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'bands.*.remark' => ['nullable', 'string', 'max:100'],
        ]);
    }

    /**
     * Ensures grade labels are unique and percentage ranges do not overlap.
     *
     * @param  array<int, array<string, mixed>>  $bands
     */
    private function assertBandsAreConsistent(array $bands): void
    {
        $seenGrades = [];
        $normalized = [];

        foreach ($bands as $idx => $band) {
            $grade = strtoupper(trim((string) $band['grade']));
            if (in_array($grade, $seenGrades, true)) {
                throw ValidationException::withMessages([
                    "bands.{$idx}.grade" => ["Duplicate grade '{$grade}' is not allowed in the same scale."],
                ]);
            }
            $seenGrades[] = $grade;
            $normalized[] = [
                'grade' => $grade,
                'min' => (float) $band['min_score'],
                'max' => (float) $band['max_score'],
            ];
        }

        usort($normalized, fn (array $a, array $b) => $a['min'] <=> $b['min']);

        for ($i = 1; $i < count($normalized); $i++) {
            $prev = $normalized[$i - 1];
            $curr = $normalized[$i];
            if ($curr['min'] <= $prev['max']) {
                throw ValidationException::withMessages([
                    'bands' => ["Score ranges overlap between grade {$prev['grade']} ({$prev['min']}–{$prev['max']}%) and grade {$curr['grade']} ({$curr['min']}–{$curr['max']}%)."],
                ]);
            }
        }
    }
}
