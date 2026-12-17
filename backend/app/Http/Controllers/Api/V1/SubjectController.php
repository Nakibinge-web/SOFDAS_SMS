<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Subject;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SubjectController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = Subject::query()->withCount(['students', 'teachers']);

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%")
                    ->orWhere('department', 'like', "%{$search}%");
            });
        }

        if ($department = $request->query('department')) {
            $query->where('department', $department);
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        return $this->successResponse($query->orderBy('name')->get(), 'Subjects retrieved successfully.');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'code' => ['required', 'string', 'max:30', 'unique:subjects,code'],
            'department' => ['nullable', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:500'],
            'is_compulsory' => ['nullable', 'boolean'],
            'pass_mark' => ['nullable', 'numeric', 'between:0,100'],
            'status' => ['nullable', 'in:active,inactive'],
        ]);

        $subject = Subject::query()->create([
            'name' => trim($validated['name']),
            'code' => strtoupper(trim($validated['code'])),
            'department' => ! empty($validated['department']) ? trim($validated['department']) : null,
            'description' => $validated['description'] ?? null,
            'is_compulsory' => array_key_exists('is_compulsory', $validated) ? (bool) $validated['is_compulsory'] : true,
            'pass_mark' => $validated['pass_mark'] ?? 50.00,
            'status' => $validated['status'] ?? 'active',
        ]);

        return $this->successResponse($subject->loadCount(['students', 'teachers']), 'Subject created successfully.', 201);
    }

    public function show(Subject $subject): JsonResponse
    {
        return $this->successResponse($subject->loadCount(['students', 'teachers']));
    }

    public function update(Request $request, Subject $subject): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:100'],
            'code' => ['sometimes', 'required', 'string', 'max:30', 'unique:subjects,code,'.$subject->id],
            'department' => ['nullable', 'string', 'max:80'],
            'description' => ['nullable', 'string', 'max:500'],
            'is_compulsory' => ['nullable', 'boolean'],
            'pass_mark' => ['nullable', 'numeric', 'between:0,100'],
            'status' => ['sometimes', 'required', 'in:active,inactive'],
        ]);

        if (isset($validated['code'])) {
            $validated['code'] = strtoupper(trim($validated['code']));
        }

        $subject->update($validated);

        return $this->successResponse($subject->fresh()->loadCount(['students', 'teachers']), 'Subject updated successfully.');
    }

    public function destroy(Subject $subject): JsonResponse
    {
        $subject->delete();

        return $this->successResponse(null, 'Subject deleted successfully.');
    }
}
