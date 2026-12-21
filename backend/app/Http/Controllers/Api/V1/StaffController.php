<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreStaffRequest;
use App\Http\Resources\StaffResource;
use App\Models\Staff;
use App\Services\StaffService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class StaffController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly StaffService $staffService) {}

    public function index(Request $request): JsonResponse
    {
        $query = Staff::query()->with(['user.roles', 'user.teacher.subjects', 'user.teacher.streams.schoolClass']);

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('first_name', 'like', "%{$search}%")
                    ->orWhere('last_name', 'like', "%{$search}%")
                    ->orWhere('staff_number', 'like', "%{$search}%")
                    ->orWhere('department', 'like', "%{$search}%")
                    ->orWhere('designation', 'like', "%{$search}%");
            });
        }

        if ($department = $request->query('department')) {
            $query->where('department', $department);
        }

        if ($category = $request->query('staff_category')) {
            $query->where('staff_category', $category);
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        $perPage = min(max((int) $request->query('per_page', 15), 1), 100);

        return $this->paginatedResponse($query->latest('id')->paginate($perPage), StaffResource::class, 'Staff retrieved successfully.');
    }

    public function store(StoreStaffRequest $request): JsonResponse
    {
        $staff = $this->staffService->create($request->validated());

        return $this->successResponse(new StaffResource($staff), 'Staff member registered successfully.', 201);
    }

    public function show(Staff $staff): JsonResponse
    {
        $staff->load(['user.roles', 'user.teacher.subjects', 'user.teacher.streams.schoolClass']);

        return $this->successResponse(new StaffResource($staff), 'Staff retrieved successfully.');
    }

    public function update(Request $request, Staff $staff): JsonResponse
    {
        $validated = $request->validate([
            'first_name' => ['sometimes', 'required', 'string', 'max:80'],
            'last_name' => ['sometimes', 'required', 'string', 'max:80'],
            'email' => ['sometimes', 'required', 'email', 'max:150', Rule::unique('users', 'email')->ignore($staff->user_id)],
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

        $updated = $this->staffService->update($staff, $validated);

        return $this->successResponse(new StaffResource($updated), 'Staff updated successfully.');
    }

    public function toggleStatus(Staff $staff): JsonResponse
    {
        $updated = $this->staffService->toggleStatus($staff);

        return $this->successResponse(new StaffResource($updated), "Staff account is now {$updated->status}.");
    }

    public function destroy(Request $request, Staff $staff): JsonResponse
    {
        if ($staff->user_id === $request->user()?->id) {
            return $this->errorResponse('You cannot delete your own active account.', 422);
        }

        $this->staffService->delete($staff);

        return $this->successResponse(null, 'Staff member deleted successfully.');
    }
}
