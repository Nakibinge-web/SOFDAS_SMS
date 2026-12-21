<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Role;
use App\Models\Staff;
use App\Models\Stream;
use App\Models\Subject;
use App\Models\Teacher;
use App\Services\StaffService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class TeacherController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly StaffService $staffService) {}

    public function index(Request $request): JsonResponse
    {
        $query = Teacher::query()->with(['user.roles', 'user.staff', 'subjects', 'streams.schoolClass']);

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
        $teacher->load(['user.roles', 'user.staff', 'subjects', 'streams.schoolClass']);

        return $this->successResponse($this->formatTeacher($teacher), 'Teacher profile retrieved.');
    }

    public function update(Request $request, Teacher $teacher): JsonResponse
    {
        $validated = $request->validate([
            'first_name' => ['sometimes', 'required', 'string', 'max:80'],
            'last_name' => ['sometimes', 'required', 'string', 'max:80'],
            'email' => ['sometimes', 'required', 'email', 'max:150', Rule::unique('users', 'email')->ignore($teacher->user_id)],
            'password' => ['nullable', 'string', 'min:8', 'max:100'],
            'staff_category' => ['sometimes', 'required', 'in:teaching,non_teaching'],
            'gender' => ['nullable', 'in:male,female,other'],
            'date_of_birth' => ['nullable', 'date'],
            'phone' => ['nullable', 'string', 'max:30'],
            'address' => ['nullable', 'string', 'max:500'],
            'department' => ['nullable', 'string', 'max:80'],
            'designation' => ['nullable', 'string', 'max:100'],
            'specialization' => ['nullable', 'string', 'max:120'],
            'qualification' => ['nullable', 'string', 'max:150'],
            'employment_type' => ['nullable', 'in:full_time,part_time,contract'],
            'hire_date' => ['nullable', 'date'],
            'salary' => ['nullable', 'numeric', 'min:0'],
            'status' => ['sometimes', 'required', 'in:active,on_leave,inactive'],
            'roles' => ['sometimes', 'array', 'min:1'],
            'roles.*' => ['string', 'exists:roles,name'],
        ]);

        $linkedStaff = Staff::query()->where('user_id', $teacher->user_id)->first();
        if ($linkedStaff) {
            if (! array_key_exists('designation', $validated) && array_key_exists('specialization', $validated)) {
                $validated['designation'] = $validated['specialization'];
            }
            $this->staffService->update($linkedStaff, $validated);
            $refreshed = Teacher::withTrashed()->with(['user.roles', 'user.staff', 'subjects', 'streams.schoolClass'])->find($teacher->id);

            return $this->successResponse(
                $refreshed ? $this->formatTeacher($refreshed) : null,
                'Teacher updated successfully.'
            );
        }

        DB::transaction(function () use ($teacher, $validated): void {
            $teacher->fill(array_intersect_key($validated, array_flip([
                'first_name',
                'last_name',
                'gender',
                'date_of_birth',
                'phone',
                'email',
                'address',
                'department',
                'specialization',
                'qualification',
                'employment_type',
                'hire_date',
                'salary',
                'status',
            ])));
            if (array_key_exists('designation', $validated) && ! array_key_exists('specialization', $validated)) {
                $teacher->specialization = $validated['designation'];
            }
            $teacher->save();

            if ($teacher->user) {
                $userUpdates = [
                    'name' => trim($teacher->first_name.' '.$teacher->last_name),
                    'phone' => $teacher->phone,
                    'status' => $teacher->status,
                ];
                if (! empty($validated['email'])) {
                    $userUpdates['email'] = strtolower(trim((string) $validated['email']));
                }
                if (! empty($validated['password'])) {
                    $userUpdates['password'] = Hash::make((string) $validated['password']);
                }
                $teacher->user->update($userUpdates);

                if (! empty($validated['roles']) && is_array($validated['roles'])) {
                    $roleIds = Role::query()->whereIn('name', $validated['roles'])->pluck('id')->all();
                    $teacher->user->roles()->sync($roleIds);
                }

                if ($teacher->status !== 'active') {
                    $teacher->user->tokens()->delete();
                }
            }
        });

        $teacher->refresh()->load(['user.roles', 'user.staff', 'subjects', 'streams.schoolClass']);

        return $this->successResponse($this->formatTeacher($teacher), 'Teacher updated successfully.');
    }

    public function destroy(Request $request, Teacher $teacher): JsonResponse
    {
        if ($teacher->user_id === $request->user()?->id) {
            return $this->errorResponse('You cannot delete your own active account.', 422);
        }

        $linkedStaff = Staff::query()->where('user_id', $teacher->user_id)->first();
        if ($linkedStaff) {
            $this->staffService->delete($linkedStaff);
        } else {
            DB::transaction(function () use ($teacher): void {
                $teacher->update(['status' => 'inactive']);
                if ($teacher->user) {
                    $teacher->user->update(['status' => 'inactive']);
                    $teacher->user->tokens()->delete();
                }
                $teacher->delete();
            });
        }

        return $this->successResponse(null, 'Teacher deleted successfully.');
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

    public function syncAssignments(Request $request, Teacher $teacher): JsonResponse
    {
        $validated = $request->validate([
            'stream_ids' => ['nullable', 'array'],
            'stream_ids.*' => ['integer', 'exists:streams,id'],
            'class_ids' => ['nullable', 'array'],
            'class_ids.*' => ['integer', 'exists:classes,id'],
            'class_teacher_stream_ids' => ['nullable', 'array'],
            'class_teacher_stream_ids.*' => ['integer', 'exists:streams,id'],
            'subject_ids' => ['nullable', 'array'],
            'subject_ids.*' => ['integer', 'exists:subjects,id'],
            'primary_subject_ids' => ['nullable', 'array'],
            'primary_subject_ids.*' => ['integer', 'exists:subjects,id'],
            'academic_year' => ['nullable', 'string', 'max:20'],
            'mode' => ['nullable', 'in:sync,attach'],
        ]);

        $mode = $validated['mode'] ?? 'sync';
        $academicYear = $validated['academic_year'] ?? now()->format('Y');
        $today = now()->toDateString();

        $streamIds = array_map('intval', $validated['stream_ids'] ?? []);
        if (! empty($validated['class_ids'])) {
            $classStreamIds = Stream::query()
                ->whereIn('class_id', $validated['class_ids'])
                ->pluck('id')
                ->map(fn ($id) => (int) $id)
                ->all();
            $streamIds = array_values(array_unique(array_merge($streamIds, $classStreamIds)));
        } else {
            $streamIds = array_values(array_unique($streamIds));
        }

        $classTeacherStreamIds = array_map('intval', $validated['class_teacher_stream_ids'] ?? []);
        $subjectIds = array_values(array_unique(array_map('intval', $validated['subject_ids'] ?? [])));
        $primarySubjectIds = array_map('intval', $validated['primary_subject_ids'] ?? []);

        DB::transaction(function () use (
            $teacher,
            $validated,
            $mode,
            $streamIds,
            $classTeacherStreamIds,
            $subjectIds,
            $primarySubjectIds,
            $academicYear,
            $today
        ): void {
            if (array_key_exists('stream_ids', $validated) || array_key_exists('class_ids', $validated)) {
                $streamPivot = [];
                foreach ($streamIds as $streamId) {
                    $streamPivot[$streamId] = [
                        'is_class_teacher' => in_array($streamId, $classTeacherStreamIds, true),
                        'academic_year' => $academicYear,
                        'assigned_at' => $today,
                        'status' => 'active',
                    ];
                }

                if ($mode === 'attach') {
                    $teacher->streams()->syncWithoutDetaching($streamPivot);
                } else {
                    $teacher->streams()->sync($streamPivot);
                }
            }

            if (array_key_exists('subject_ids', $validated)) {
                $subjectPivot = [];
                foreach ($subjectIds as $subjectId) {
                    $subjectPivot[$subjectId] = [
                        'is_primary' => in_array($subjectId, $primarySubjectIds, true),
                        'assigned_at' => $today,
                        'status' => 'active',
                    ];
                }

                if ($mode === 'attach') {
                    $teacher->subjects()->syncWithoutDetaching($subjectPivot);
                } else {
                    $teacher->subjects()->sync($subjectPivot);
                }
            }
        });

        $teacher->load(['user.roles', 'user.staff', 'subjects', 'streams.schoolClass']);

        return $this->successResponse($this->formatTeacher($teacher), 'Teacher assignments updated successfully.');
    }

    public function assignStream(Request $request, Teacher $teacher): JsonResponse
    {
        $validated = $request->validate([
            'stream_id' => ['required_without:stream_ids', 'nullable', 'exists:streams,id'],
            'stream_ids' => ['required_without:stream_id', 'nullable', 'array', 'min:1'],
            'stream_ids.*' => ['integer', 'exists:streams,id'],
            'is_class_teacher' => ['nullable', 'boolean'],
            'academic_year' => ['nullable', 'string', 'max:20'],
        ]);

        $ids = ! empty($validated['stream_ids'])
            ? array_values(array_unique(array_map('intval', $validated['stream_ids'])))
            : [(int) $validated['stream_id']];

        $pivot = [];
        foreach ($ids as $id) {
            $pivot[$id] = [
                'is_class_teacher' => (bool) ($validated['is_class_teacher'] ?? false),
                'academic_year' => $validated['academic_year'] ?? now()->format('Y'),
                'assigned_at' => now()->toDateString(),
                'status' => 'active',
            ];
        }

        $teacher->streams()->syncWithoutDetaching($pivot);

        $teacher->load(['user.roles', 'user.staff', 'subjects', 'streams.schoolClass']);

        return $this->successResponse($this->formatTeacher($teacher), 'Stream(s) assigned to teacher.', 201);
    }

    public function removeStream(Teacher $teacher, Stream $stream): JsonResponse
    {
        $teacher->streams()->detach($stream->id);

        return $this->successResponse(null, 'Stream assignment removed.');
    }

    public function assignSubject(Request $request, Teacher $teacher): JsonResponse
    {
        $validated = $request->validate([
            'subject_id' => ['required_without:subject_ids', 'nullable', 'exists:subjects,id'],
            'subject_ids' => ['required_without:subject_id', 'nullable', 'array', 'min:1'],
            'subject_ids.*' => ['integer', 'exists:subjects,id'],
            'is_primary' => ['nullable', 'boolean'],
        ]);

        $ids = ! empty($validated['subject_ids'])
            ? array_values(array_unique(array_map('intval', $validated['subject_ids'])))
            : [(int) $validated['subject_id']];

        $pivot = [];
        foreach ($ids as $id) {
            $pivot[$id] = [
                'is_primary' => (bool) ($validated['is_primary'] ?? false),
                'assigned_at' => now()->toDateString(),
                'status' => 'active',
            ];
        }

        $teacher->subjects()->syncWithoutDetaching($pivot);

        $teacher->load(['user.roles', 'user.staff', 'subjects', 'streams.schoolClass']);

        return $this->successResponse($this->formatTeacher($teacher), 'Subject(s) assigned to teacher.', 201);
    }

    public function removeSubject(Teacher $teacher, Subject $subject): JsonResponse
    {
        $teacher->subjects()->detach($subject->id);

        return $this->successResponse(null, 'Subject assignment removed.');
    }

    private function formatTeacher(Teacher $t): array
    {
        $staff = $t->relationLoaded('user') && $t->user?->relationLoaded('staff')
            ? $t->user->staff
            : null;

        return [
            'id' => $t->id,
            'staff_id' => $staff?->id,
            'staff_number' => $staff?->staff_number,
            'staff_category' => $staff?->staff_category ?? Staff::CATEGORY_TEACHING,
            'user_id' => $t->user_id,
            'employee_number' => $t->employee_number,
            'first_name' => $t->first_name,
            'last_name' => $t->last_name,
            'full_name' => $t->full_name,
            'email' => $t->email ?? $t->user?->email,
            'gender' => $t->gender ?? $staff?->gender,
            'date_of_birth' => $t->date_of_birth?->toDateString() ?? $staff?->date_of_birth?->toDateString(),
            'phone' => $t->phone ?? $staff?->phone,
            'address' => $t->address ?? $staff?->address,
            'department' => $t->department ?? $staff?->department,
            'designation' => $staff?->designation ?? $t->specialization,
            'specialization' => $t->specialization,
            'qualification' => $t->qualification ?? $staff?->qualification,
            'employment_type' => $t->employment_type,
            'hire_date' => $t->hire_date?->toDateString() ?? $staff?->hire_date?->toDateString(),
            'salary' => $t->salary !== null ? (string) $t->salary : ($staff?->salary !== null ? (string) $staff->salary : null),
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
