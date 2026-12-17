<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AcademicTerm;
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

        return $this->successResponse($query->orderBy('start_date')->get(), 'Academic terms retrieved.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'academic_year_id' => ['required', 'exists:academic_years,id'],
            'name' => ['required', 'string', 'max:60'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after:start_date'],
            'is_current' => ['nullable', 'boolean'],
        ]);

        $term = DB::transaction(function () use ($validated): AcademicTerm {
            if (! empty($validated['is_current'])) {
                AcademicTerm::query()->update(['is_current' => false]);
            }

            return AcademicTerm::query()->create([
                'academic_year_id' => $validated['academic_year_id'],
                'name' => trim($validated['name']),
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
            'name' => ['sometimes', 'required', 'string', 'max:60'],
            'start_date' => ['sometimes', 'required', 'date'],
            'end_date' => ['sometimes', 'required', 'date', 'after:start_date'],
            'is_current' => ['nullable', 'boolean'],
        ]);

        DB::transaction(function () use ($term, $validated): void {
            if (! empty($validated['is_current'])) {
                AcademicTerm::query()->whereKeyNot($term->id)->update(['is_current' => false]);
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
        });

        return $this->successResponse($term->fresh('academicYear'), 'Current term updated.');
    }

    public function destroy(AcademicTerm $term): JsonResponse
    {
        $term->delete();

        return $this->successResponse(null, 'Academic term deleted.');
    }
}
