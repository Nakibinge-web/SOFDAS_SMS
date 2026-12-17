<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Stream;
use App\Models\Subject;
use App\Models\Teacher;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TeacherController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = Teacher::query()->with(['user.roles', 'subjects', 'streams.schoolClass']);

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('first_name', 'like', "%{$search}%")
                    ->orWhere('last_name', 'like', "%{$search}%")
                    ->orWhere('employee_number', 'like', "%{$search}%")
                    ->orWhere('department', 'like', "%{$search}%")
                    ->orWhere('specialization', 'like', "%{$search}%");
            });
        }

        $perPage = min(max((int) $request->query('per_page', 15), 1), 100);
        $paginator = $query->latest('id')->paginate($perPage);

        return response()->json([
            'success' => true,
            'message' => 'Teachers retrieved successfully.',
            'data' => collect($paginator->items())->map(fn (Teacher $t) => $this->formatTeacher($t))->values()->all(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'from' => $paginator->firstItem(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'to' => $paginator->lastItem(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function show(Teacher $teacher): JsonResponse
    {
        $teacher->load(['user.roles', 'subjects', 'streams.schoolClass']);

        return $this->successResponse($this->formatTeacher($teacher), 'Teacher profile retrieved.');
    }

    public function assignments(Teacher $teacher): JsonResponse
    {
        $teacher->load(['subjects', 'streams.schoolClass']);

        return $this->successResponse([
            'subjects' => $teacher->subjects->map(fn (Subject $s) => [
                'id' => $s->id,
                'name' => $s->name,
                'code' => $s->code,
                'is_primary' => (bool) ($s->pivot?->is_primary ?? false),
                'assigned_at' => $s->pivot?->assigned_at,
            ])->values()->all(),
            'streams' => $teacher->streams->map(fn (Stream $st) => [
                'id' => $st->id,
                'name' => $st->name,
                'class_id' => $st->class_id,
                'class_name' => $st->schoolClass?->name,
                'is_class_teacher' => (bool) ($st->pivot?->is_class_teacher ?? false),
                'academic_year' => $st->pivot?->academic_year,
            ])->values()->all(),
        ], 'Teacher assignments retrieved.');
    }

    public function assignStream(Request $request, Teacher $teacher): JsonResponse
    {
        $validated = $request->validate([
            'stream_id' => ['required', 'exists:streams,id'],
            'is_class_teacher' => ['nullable', 'boolean'],
            'academic_year' => ['nullable', 'string', 'max:20'],
        ]);

        $teacher->streams()->syncWithoutDetaching([
            (int) $validated['stream_id'] => [
                'is_class_teacher' => (bool) ($validated['is_class_teacher'] ?? false),
                'academic_year' => $validated['academic_year'] ?? now()->format('Y'),
                'assigned_at' => now()->toDateString(),
                'status' => 'active',
            ],
        ]);

        $teacher->load(['user.roles', 'subjects', 'streams.schoolClass']);

        return $this->successResponse($this->formatTeacher($teacher), 'Stream assigned to teacher.', 201);
    }

    public function removeStream(Teacher $teacher, Stream $stream): JsonResponse
    {
        $teacher->streams()->detach($stream->id);

        return $this->successResponse(null, 'Stream assignment removed.');
    }

    public function assignSubject(Request $request, Teacher $teacher): JsonResponse
    {
        $validated = $request->validate([
            'subject_id' => ['required', 'exists:subjects,id'],
            'is_primary' => ['nullable', 'boolean'],
        ]);

        $teacher->subjects()->syncWithoutDetaching([
            (int) $validated['subject_id'] => [
                'is_primary' => (bool) ($validated['is_primary'] ?? false),
                'assigned_at' => now()->toDateString(),
                'status' => 'active',
            ],
        ]);

        $teacher->load(['user.roles', 'subjects', 'streams.schoolClass']);

        return $this->successResponse($this->formatTeacher($teacher), 'Subject assigned to teacher.', 201);
    }

    public function removeSubject(Teacher $teacher, Subject $subject): JsonResponse
    {
        $teacher->subjects()->detach($subject->id);

        return $this->successResponse(null, 'Subject assignment removed.');
    }

    private function formatTeacher(Teacher $t): array
    {
        return [
            'id' => $t->id,
            'user_id' => $t->user_id,
            'employee_number' => $t->employee_number,
            'first_name' => $t->first_name,
            'last_name' => $t->last_name,
            'full_name' => $t->full_name,
            'email' => $t->email ?? $t->user?->email,
            'phone' => $t->phone,
            'department' => $t->department,
            'specialization' => $t->specialization,
            'qualification' => $t->qualification,
            'employment_type' => $t->employment_type,
            'hire_date' => $t->hire_date?->toDateString(),
            'status' => $t->status,
            'roles' => $t->user?->roles->map(fn ($r) => [
                'id' => $r->id,
                'name' => $r->name,
                'display_name' => $r->display_name,
            ])->values()->all() ?? [],
            'subjects' => $t->subjects->map(fn (Subject $s) => [
                'id' => $s->id,
                'name' => $s->name,
                'code' => $s->code,
                'is_primary' => (bool) ($s->pivot?->is_primary ?? false),
            ])->values()->all(),
            'streams' => $t->streams->map(fn (Stream $st) => [
                'id' => $st->id,
                'name' => $st->name,
                'class_id' => $st->class_id,
                'class_name' => $st->schoolClass?->name,
                'is_class_teacher' => (bool) ($st->pivot?->is_class_teacher ?? false),
            ])->values()->all(),
        ];
    }
}
