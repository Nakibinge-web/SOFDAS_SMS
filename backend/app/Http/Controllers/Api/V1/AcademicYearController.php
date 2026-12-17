<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AcademicYear;
use App\Services\AuditService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AcademicYearController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly AuditService $audit) {}

    public function index(): JsonResponse
    {
        $years = AcademicYear::query()->with('terms')->orderByDesc('start_date')->get();

        return $this->successResponse($years, 'Academic years retrieved.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:50', 'unique:academic_years,name'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after:start_date'],
            'is_current' => ['nullable', 'boolean'],
        ]);

        $year = DB::transaction(function () use ($validated): AcademicYear {
            if (! empty($validated['is_current'])) {
                AcademicYear::query()->update(['is_current' => false]);
            }

            $created = AcademicYear::query()->create([
                'name' => trim($validated['name']),
                'start_date' => $validated['start_date'],
                'end_date' => $validated['end_date'],
                'is_current' => (bool) ($validated['is_current'] ?? false),
            ]);

            $this->audit->log('academic_year.created', $created, null, $created->toArray());

            return $created;
        });

        return $this->successResponse($year->load('terms'), 'Academic year created.', 201);
    }

    public function show(AcademicYear $academicYear): JsonResponse
    {
        return $this->successResponse($academicYear->load('terms'));
    }

    public function update(Request $request, AcademicYear $academicYear): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:50', 'unique:academic_years,name,'.$academicYear->id],
            'start_date' => ['sometimes', 'required', 'date'],
            'end_date' => ['sometimes', 'required', 'date', 'after:start_date'],
            'is_current' => ['nullable', 'boolean'],
        ]);

        DB::transaction(function () use ($academicYear, $validated): void {
            if (! empty($validated['is_current'])) {
                AcademicYear::query()->whereKeyNot($academicYear->id)->update(['is_current' => false]);
            }
            $academicYear->update($validated);
        });

        return $this->successResponse($academicYear->fresh('terms'), 'Academic year updated.');
    }

    public function setCurrent(AcademicYear $academicYear): JsonResponse
    {
        DB::transaction(function () use ($academicYear): void {
            AcademicYear::query()->update(['is_current' => false]);
            $academicYear->update(['is_current' => true]);
        });

        return $this->successResponse($academicYear->fresh('terms'), 'Current academic year updated.');
    }

    public function destroy(AcademicYear $academicYear): JsonResponse
    {
        $academicYear->delete();

        return $this->successResponse(null, 'Academic year deleted.');
    }
}
