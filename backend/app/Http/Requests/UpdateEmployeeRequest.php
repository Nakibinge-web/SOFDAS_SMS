<?php

namespace App\Http\Requests;

use App\Models\Employee;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateEmployeeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $nullableStrings = [
            'employee_number',
            'middle_name',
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
            'department',
            'job_title',
            'qualification',
            'bank_name',
            'bank_account_number',
            'hire_date',
            'notes',
        ];

        $normalized = [];
        foreach ($nullableStrings as $field) {
            if ($this->has($field)) {
                $val = $this->input($field);
                if (is_string($val)) {
                    $trimmed = trim($val);
                    $normalized[$field] = $trimmed === '' ? null : $trimmed;
                }
            }
        }

        if ($this->has('employee_type') && is_string($this->input('employee_type'))) {
            $normalized['employee_type'] = strtolower(trim($this->input('employee_type')));
        }

        if ($this->has('salary_currency') && is_string($this->input('salary_currency'))) {
            $cur = strtoupper(trim($this->input('salary_currency')));
            $normalized['salary_currency'] = $cur === '' ? 'UGX' : $cur;
        }

        if ($normalized !== []) {
            $this->merge($normalized);
        }
    }

    public function rules(): array
    {
        /** @var Employee|null $employee */
        $employee = $this->route('employee');
        $employeeId = $employee?->id;

        return [
            'employee_number' => ['sometimes', 'required', 'string', 'max:40', Rule::unique('employees', 'employee_number')->ignore($employeeId)],
            'first_name' => ['sometimes', 'required', 'string', 'max:80'],
            'middle_name' => ['nullable', 'string', 'max:80'],
            'last_name' => ['sometimes', 'required', 'string', 'max:80'],
            'gender' => ['nullable', 'in:male,female,other'],
            'date_of_birth' => ['nullable', 'date', 'before:today'],
            'national_id' => ['nullable', 'string', 'max:60'],
            'nationality' => ['nullable', 'string', 'max:60'],
            'marital_status' => ['nullable', 'in:single,married,divorced,widowed'],
            'phone' => ['nullable', 'string', 'max:30'],
            'email' => ['nullable', 'email', 'max:150'],
            'address' => ['nullable', 'string', 'max:500'],
            'emergency_contact_name' => ['nullable', 'string', 'max:120'],
            'emergency_contact_phone' => ['nullable', 'string', 'max:30'],
            'emergency_contact_relationship' => ['nullable', 'string', 'max:50'],
            'tin' => ['nullable', 'string', 'max:50', Rule::unique('employees', 'tin')->ignore($employeeId)],
            'employee_type' => ['sometimes', 'required', 'string', 'max:60'],
            'department' => ['nullable', 'string', 'max:80'],
            'job_title' => ['nullable', 'string', 'max:100'],
            'qualification' => ['nullable', 'string', 'max:150'],
            'employment_type' => ['sometimes', 'required', Rule::in([Employee::EMPLOYMENT_FULL_TIME, Employee::EMPLOYMENT_PART_TIME])],
            'salary' => ['sometimes', 'required', 'numeric', 'min:0', 'max:999999999.99'],
            'salary_currency' => ['nullable', 'string', 'max:10'],
            'pay_frequency' => ['nullable', Rule::in(array_keys(Employee::PAY_FREQUENCIES))],
            'bank_name' => ['nullable', 'string', 'max:100'],
            'bank_account_number' => ['nullable', 'string', 'max:60'],
            'hire_date' => ['nullable', 'date'],
            'status' => ['sometimes', 'required', Rule::in(Employee::STATUSES)],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
