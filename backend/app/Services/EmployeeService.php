<?php

namespace App\Services;

use App\Models\Employee;
use Illuminate\Support\Facades\DB;

class EmployeeService
{
    public function __construct(private readonly AuditService $audit) {}

    public function generateEmployeeNumber(): string
    {
        $year = now()->format('Y');
        $prefix = "EMP-{$year}-";

        $latest = Employee::withTrashed()
            ->where('employee_number', 'like', "{$prefix}%")
            ->orderByDesc('employee_number')
            ->value('employee_number');

        $next = 1;
        if ($latest) {
            $parts = explode('-', $latest);
            $next = ((int) end($parts)) + 1;
        }

        return sprintf('%s%04d', $prefix, $next);
    }

    /**
     * Register a school employee record (completely decoupled from system users).
     *
     * @param  array<string, mixed>  $data
     */
    public function create(array $data): Employee
    {
        return DB::transaction(function () use ($data): Employee {
            $employee = Employee::query()->create([
                'employee_number' => ! empty($data['employee_number'])
                    ? strtoupper(trim((string) $data['employee_number']))
                    : $this->generateEmployeeNumber(),
                'first_name' => trim((string) $data['first_name']),
                'middle_name' => ! empty($data['middle_name']) ? trim((string) $data['middle_name']) : null,
                'last_name' => trim((string) $data['last_name']),
                'gender' => $data['gender'] ?? null,
                'date_of_birth' => $data['date_of_birth'] ?? null,
                'national_id' => $data['national_id'] ?? null,
                'nationality' => $data['nationality'] ?? null,
                'marital_status' => $data['marital_status'] ?? null,
                'phone' => $data['phone'] ?? null,
                'email' => ! empty($data['email']) ? strtolower(trim((string) $data['email'])) : null,
                'address' => $data['address'] ?? null,
                'emergency_contact_name' => $data['emergency_contact_name'] ?? null,
                'emergency_contact_phone' => $data['emergency_contact_phone'] ?? null,
                'emergency_contact_relationship' => $data['emergency_contact_relationship'] ?? null,
                'tin' => isset($data['tin']) && trim((string) $data['tin']) !== '' ? strtoupper(trim((string) $data['tin'])) : null,
                'employee_type' => strtolower(trim((string) $data['employee_type'])),
                'department' => $data['department'] ?? null,
                'job_title' => $data['job_title'] ?? null,
                'qualification' => $data['qualification'] ?? null,
                'employment_type' => $data['employment_type'] ?? Employee::EMPLOYMENT_FULL_TIME,
                'salary' => number_format((float) ($data['salary'] ?? 0), 2, '.', ''),
                'salary_currency' => strtoupper((string) ($data['salary_currency'] ?? 'UGX')),
                'pay_frequency' => $data['pay_frequency'] ?? 'monthly',
                'bank_name' => $data['bank_name'] ?? null,
                'bank_account_number' => $data['bank_account_number'] ?? null,
                'hire_date' => $data['hire_date'] ?? now()->toDateString(),
                'status' => $data['status'] ?? 'active',
                'notes' => $data['notes'] ?? null,
            ]);

            $this->audit->log('employee.created', $employee, null, $employee->toArray());

            return $employee;
        });
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function update(Employee $employee, array $data): Employee
    {
        return DB::transaction(function () use ($employee, $data): Employee {
            $old = $employee->toArray();

            $updatable = [
                'employee_number',
                'first_name',
                'middle_name',
                'last_name',
                'gender',
                'date_of_birth',
                'national_id',
                'nationality',
                'marital_status',
                'phone',
                'email',
                'address',
                'emergency_contact_name',
                'emergency_contact_phone',
                'emergency_contact_relationship',
                'tin',
                'employee_type',
                'department',
                'job_title',
                'qualification',
                'employment_type',
                'salary',
                'salary_currency',
                'pay_frequency',
                'bank_name',
                'bank_account_number',
                'hire_date',
                'status',
                'notes',
            ];

            $payload = array_intersect_key($data, array_flip($updatable));

            if (array_key_exists('employee_number', $payload) && is_string($payload['employee_number'])) {
                $payload['employee_number'] = strtoupper(trim($payload['employee_number']));
            }
            if (array_key_exists('first_name', $payload) && is_string($payload['first_name'])) {
                $payload['first_name'] = trim($payload['first_name']);
            }
            if (array_key_exists('last_name', $payload) && is_string($payload['last_name'])) {
                $payload['last_name'] = trim($payload['last_name']);
            }
            if (array_key_exists('email', $payload)) {
                $payload['email'] = ! empty($payload['email']) ? strtolower(trim((string) $payload['email'])) : null;
            }
            if (array_key_exists('tin', $payload)) {
                $payload['tin'] = ! empty($payload['tin']) ? strtoupper(trim((string) $payload['tin'])) : null;
            }
            if (array_key_exists('employee_type', $payload) && is_string($payload['employee_type'])) {
                $payload['employee_type'] = strtolower(trim($payload['employee_type']));
            }
            if (array_key_exists('salary', $payload)) {
                $payload['salary'] = number_format((float) $payload['salary'], 2, '.', '');
            }
            if (array_key_exists('salary_currency', $payload) && is_string($payload['salary_currency'])) {
                $payload['salary_currency'] = strtoupper(trim($payload['salary_currency'])) ?: 'UGX';
            }

            $employee->fill($payload);
            $employee->save();

            $this->audit->log('employee.updated', $employee, $old, $employee->toArray());

            return $employee->fresh();
        });
    }

    public function toggleStatus(Employee $employee): Employee
    {
        $nextStatus = $employee->status === 'active' ? 'inactive' : 'active';

        return $this->update($employee, ['status' => $nextStatus]);
    }

    public function delete(Employee $employee, bool $hard = false): void
    {
        DB::transaction(function () use ($employee, $hard): void {
            $old = $employee->toArray();

            if ($hard) {
                $employee->forceDelete();
            } else {
                $employee->update(['status' => 'inactive']);
                $employee->delete();
            }

            $this->audit->log('employee.deleted', $employee, $old, null);
        });
    }

    /**
     * @return array<string, mixed>
     */
    public function summary(): array
    {
        $employees = Employee::query()->get();
        $activeEmployees = $employees->where('status', 'active');

        $byType = $employees
            ->groupBy('employee_type')
            ->map(function ($group, $type) {
                return [
                    'employee_type' => $type,
                    'label' => Employee::EMPLOYEE_TYPES[$type] ?? ucwords(str_replace('_', ' ', (string) $type)),
                    'count' => $group->count(),
                    'total_salary' => number_format((float) $group->sum('salary'), 2, '.', ''),
                ];
            })
            ->sortByDesc('count')
            ->values()
            ->all();

        $departments = $employees
            ->pluck('department')
            ->filter()
            ->unique()
            ->sort()
            ->values()
            ->all();

        return [
            'currency' => 'UGX',
            'total_employees' => $employees->count(),
            'active_employees' => $activeEmployees->count(),
            'inactive_employees' => $employees->count() - $activeEmployees->count(),
            'full_time_count' => $employees->where('employment_type', Employee::EMPLOYMENT_FULL_TIME)->count(),
            'part_time_count' => $employees->where('employment_type', Employee::EMPLOYMENT_PART_TIME)->count(),
            'with_tin_count' => $employees->filter(fn (Employee $e) => ! empty($e->tin))->count(),
            'without_tin_count' => $employees->filter(fn (Employee $e) => empty($e->tin))->count(),
            'total_payroll' => number_format((float) $activeEmployees->sum('salary'), 2, '.', ''),
            'average_salary' => $activeEmployees->count() > 0
                ? number_format((float) $activeEmployees->avg('salary'), 2, '.', '')
                : '0.00',
            'by_type' => $byType,
            'departments' => $departments,
            'employee_type_options' => collect(Employee::EMPLOYEE_TYPES)
                ->map(fn ($label, $value) => ['value' => $value, 'label' => $label])
                ->values()
                ->all(),
        ];
    }
}
