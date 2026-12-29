<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreEmployeeRequest;
use App\Http\Requests\UpdateEmployeeRequest;
use App\Http\Resources\EmployeeResource;
use App\Models\Employee;
use App\Services\EmployeeService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class EmployeeController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly EmployeeService $employeeService) {}

    public function index(Request $request): JsonResponse
    {
        $query = Employee::query();

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('first_name', 'like', "%{$search}%")
                    ->orWhere('middle_name', 'like', "%{$search}%")
                    ->orWhere('last_name', 'like', "%{$search}%")
                    ->orWhere('employee_number', 'like', "%{$search}%")
                    ->orWhere('tin', 'like', "%{$search}%")
                    ->orWhere('national_id', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('employee_type', 'like', "%{$search}%")
                    ->orWhere('department', 'like', "%{$search}%")
                    ->orWhere('job_title', 'like', "%{$search}%");
            });
        }

        if ($employeeType = $request->query('employee_type')) {
            $query->where('employee_type', strtolower((string) $employeeType));
        }

        if ($employmentType = $request->query('employment_type')) {
            $query->where('employment_type', $employmentType);
        }

        if ($department = $request->query('department')) {
            $query->where('department', $department);
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        if ($request->filled('has_tin')) {
            $hasTin = filter_var($request->query('has_tin'), FILTER_VALIDATE_BOOLEAN);
            if ($hasTin) {
                $query->whereNotNull('tin')->where('tin', '!=', '');
            } else {
                $query->where(function ($q) {
                    $q->whereNull('tin')->orWhere('tin', '');
                });
            }
        }

        $perPage = min(max((int) $request->query('per_page', 15), 1), 100);

        return $this->paginatedResponse(
            $query->latest('id')->paginate($perPage),
            EmployeeResource::class,
            'Employees retrieved successfully.'
        );
    }

    public function summary(): JsonResponse
    {
        return $this->successResponse(
            $this->employeeService->summary(),
            'Employee summary retrieved successfully.'
        );
    }

    public function store(StoreEmployeeRequest $request): JsonResponse
    {
        $employee = $this->employeeService->create($request->validated());

        return $this->successResponse(
            (new EmployeeResource($employee))->resolve(),
            'Employee registered successfully.',
            201
        );
    }

    public function show(Employee $employee): JsonResponse
    {
        return $this->successResponse(
            (new EmployeeResource($employee))->resolve(),
            'Employee details retrieved successfully.'
        );
    }

    public function update(UpdateEmployeeRequest $request, Employee $employee): JsonResponse
    {
        $updated = $this->employeeService->update($employee, $request->validated());

        return $this->successResponse(
            (new EmployeeResource($updated))->resolve(),
            'Employee updated successfully.'
        );
    }

    public function toggleStatus(Employee $employee): JsonResponse
    {
        $updated = $this->employeeService->toggleStatus($employee);

        return $this->successResponse(
            (new EmployeeResource($updated))->resolve(),
            "Employee record is now {$updated->status}."
        );
    }

    public function destroy(Request $request, Employee $employee): JsonResponse
    {
        $hard = filter_var($request->query('hard', false), FILTER_VALIDATE_BOOLEAN);
        $this->employeeService->delete($employee, $hard);

        return $this->successResponse(null, 'Employee deleted successfully.');
    }
}
