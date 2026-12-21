<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AcademicTerm;
use App\Models\Examination;
use App\Models\GradingScale;
use App\Services\ExaminationService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ExaminationController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly ExaminationService $examinationService) {}

    public function index(Request $request): JsonResponse
    {
        $query = Examination::query()
            ->with(['academicYear', 'academicTerm', 'gradingScale.bands'])
            ->withCount('results');

        if ($yearId = $request->query('academic_year_id')) {
            $query->where('academic_year_id', $yearId);
        }
        if ($termId = $request->query('academic_term_id')) {
            $query->where('academic_term_id', $termId);
        }
        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        return $this->successResponse($query->latest('start_date')->latest('id')->get(), 'Examinations retrieved.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'academic_year_id' => ['required', 'exists:academic_years,id'],
            'academic_term_id' => ['required', 'exists:academic_terms,id'],
            'grading_scale_id' => ['nullable', 'exists:grading_scales,id'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'status' => ['nullable', 'in:scheduled,ongoing,completed,published'],
            'description' => ['nullable', 'string', 'max:500'],
        ]);

        $termBelongsToYear = AcademicTerm::query()
            ->where('id', $validated['academic_term_id'])
            ->where('academic_year_id', $validated['academic_year_id'])
            ->exists();

        if (! $termBelongsToYear) {
            return $this->errorResponse('The selected academic term does not belong to the chosen academic year.', 422);
        }

        $scaleId = $validated['grading_scale_id']
            ?? GradingScale::query()->where('is_default', true)->value('id')
            ?? GradingScale::query()->value('id');

        if (! $scaleId) {
            return $this->errorResponse('Please configure at least one grading scale first.', 422);
        }

        $exam = Examination::query()->create([
            'name' => trim($validated['name']),
            'academic_year_id' => (int) $validated['academic_year_id'],
            'academic_term_id' => (int) $validated['academic_term_id'],
            'grading_scale_id' => (int) $scaleId,
            'start_date' => $validated['start_date'],
            'end_date' => $validated['end_date'],
            'status' => $validated['status'] ?? 'scheduled',
            'description' => ! empty($validated['description']) ? trim((string) $validated['description']) : null,
        ]);

        return $this->successResponse(
            $exam->load(['academicYear', 'academicTerm', 'gradingScale.bands'])->loadCount('results'),
            'Examination created.',
            201
        );
    }

    public function show(Examination $examination): JsonResponse
    {
        return $this->successResponse(
            $examination->load(['academicYear', 'academicTerm', 'gradingScale.bands'])->loadCount('results')
        );
    }

    public function update(Request $request, Examination $examination): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'academic_year_id' => ['sometimes', 'required', 'exists:academic_years,id'],
            'academic_term_id' => ['sometimes', 'required', 'exists:academic_terms,id'],
            'grading_scale_id' => ['sometimes', 'exists:grading_scales,id'],
            'start_date' => ['sometimes', 'required', 'date'],
            'end_date' => ['sometimes', 'required', 'date', 'after_or_equal:start_date'],
            'status' => ['sometimes', 'in:scheduled,ongoing,completed,published'],
            'description' => ['nullable', 'string', 'max:500'],
        ]);

        $targetYearId = $validated['academic_year_id'] ?? $examination->academic_year_id;
        $targetTermId = $validated['academic_term_id'] ?? $examination->academic_term_id;

        if (isset($validated['academic_year_id']) || isset($validated['academic_term_id'])) {
            $termBelongsToYear = AcademicTerm::query()
                ->where('id', $targetTermId)
                ->where('academic_year_id', $targetYearId)
                ->exists();

            if (! $termBelongsToYear) {
                return $this->errorResponse('The selected academic term does not belong to the chosen academic year.', 422);
            }
        }

        $scaleChanged = isset($validated['grading_scale_id'])
            && (int) $validated['grading_scale_id'] !== (int) $examination->grading_scale_id;

        $examination->update($validated);

        if ($scaleChanged) {
            $this->examinationService->recalculateExamGrades($examination->fresh());
        }

        return $this->successResponse(
            $examination->fresh(['academicYear', 'academicTerm', 'gradingScale.bands'])->loadCount('results'),
            'Examination updated.'
        );
    }

    public function destroy(Examination $examination): JsonResponse
    {
        $examination->delete();

        return $this->successResponse(null, 'Examination deleted.');
    }

    public function gradingScales(): JsonResponse
    {
        return $this->successResponse(GradingScale::query()->with('bands')->get(), 'Grading scales retrieved.');
    }

    public function storeGradingScale(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100', 'unique:grading_scales,name'],
            'is_default' => ['nullable', 'boolean'],
            'description' => ['nullable', 'string', 'max:500'],
            'bands' => ['required', 'array', 'min:1'],
            'bands.*.grade' => ['required', 'string', 'max:10'],
            'bands.*.min_score' => ['required', 'numeric', 'between:0,100'],
            'bands.*.max_score' => ['required', 'numeric', 'between:0,100', 'gte:bands.*.min_score'],
            'bands.*.points' => ['nullable', 'numeric', 'min:0'],
            'bands.*.remark' => ['nullable', 'string', 'max:100'],
        ]);

        $scale = $this->examinationService->createGradingScale($validated);

        return $this->successResponse($scale, 'Grading scale created.', 201);
    }
}
