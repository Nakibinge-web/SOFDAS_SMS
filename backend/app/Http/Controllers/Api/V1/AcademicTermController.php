<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AcademicTerm;
use App\Models\AcademicYear;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AcademicTermController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = AcademicTerm::query()->with('academicYear');
        if ($yearId = $request->query('academic_year_id')) {
            $query->where('academic_year_id', $yearId);
        }

        return $this->successResponse(
            $query->orderBy('academic_year_id')->orderBy('term_number')->get(),
            'Academic terms retrieved.'
        );
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'academic_year_id' => ['required', 'exists:academic_years,id'],
            'term_number' => ['nullable', 'integer', 'in:1,2,3'],
            'name' => ['nullable', 'string', 'max:40'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after:start_date'],
            'is_current' => ['nullable', 'boolean'],
        ]);

        $termNumber = isset($validated['term_number'])
            ? (int) $validated['term_number']
            : (! empty($validated['name']) ? AcademicTerm::resolveTermNumber($validated['name']) : null);

        if (! in_array($termNumber, [1, 2, 3], true)) {
            return $this->errorResponse(
                'Only 3 academic terms are allowed: First Term, Second Term, and Third Term.',
                422
            );
        }

        $existingCount = AcademicTerm::query()
            ->where('academic_year_id', $validated['academic_year_id'])
            ->count();

        if ($existingCount >= 3) {
            return $this->errorResponse(
                'An academic year can only have 3 terms (First Term, Second Term, and Third Term).',
                422
            );
        }

        $duplicate = AcademicTerm::query()
            ->where('academic_year_id', $validated['academic_year_id'])
            ->where('term_number', $termNumber)
            ->exists();

        if ($duplicate) {
            $canonical = AcademicTerm::canonicalName($termNumber);

            return $this->errorResponse("{$canonical} already exists for this academic year.", 422);
        }

        $term = DB::transaction(function () use ($validated, $termNumber): AcademicTerm {
            if (! empty($validated['is_current'])) {
                AcademicTerm::query()->update(['is_current' => false]);
                AcademicYear::query()->update(['is_current' => false]);
                AcademicYear::query()->whereKey($validated['academic_year_id'])->update(['is_current' => true]);
            }

            return AcademicTerm::query()->create([
                'academic_year_id' => (int) $validated['academic_year_id'],
                'term_number' => $termNumber,
                'name' => AcademicTerm::canonicalName($termNumber),
                'start_date' => $validated['start_date'],
                'end_date' => $validated['end_date'],
                'is_current' => (bool) ($validated['is_current'] ?? false),
            ]);
        });

        return $this->successResponse($term->load('academicYear'), 'Academic term created.', 201);
    }

    public function update(Request $request, AcademicTerm $term): JsonResponse
    {
        $validated = $request->validate([
            'start_date' => ['sometimes', 'required', 'date'],
            'end_date' => ['sometimes', 'required', 'date', 'after:start_date'],
            'is_current' => ['nullable', 'boolean'],
        ]);

        DB::transaction(function () use ($term, $validated): void {
            if (! empty($validated['is_current'])) {
                AcademicTerm::query()->whereKeyNot($term->id)->update(['is_current' => false]);
                AcademicYear::query()->update(['is_current' => false]);
                AcademicYear::query()->whereKey($term->academic_year_id)->update(['is_current' => true]);
            }
            $term->update($validated);
        });

        return $this->successResponse($term->fresh('academicYear'), 'Academic term updated.');
    }

    public function setCurrent(AcademicTerm $term): JsonResponse
    {
        DB::transaction(function () use ($term): void {
            AcademicTerm::query()->update(['is_current' => false]);
            $term->update(['is_current' => true]);

            AcademicYear::query()->update(['is_current' => false]);
            AcademicYear::query()->whereKey($term->academic_year_id)->update(['is_current' => true]);
        });

        return $this->successResponse($term->fresh('academicYear'), 'Current term updated.');
    }

    public function destroy(AcademicTerm $term): JsonResponse
    {
        return $this->errorResponse(
            'The 3 canonical terms (First Term, Second Term, Third Term) cannot be individually deleted. Edit their dates or delete the academic year instead.',
            422
        );
    }
}
