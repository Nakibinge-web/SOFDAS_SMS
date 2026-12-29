<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class EmployeeResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'employee_number' => $this->employee_number,
            'first_name' => $this->first_name,
            'middle_name' => $this->middle_name,
            'last_name' => $this->last_name,
            'full_name' => $this->full_name,
            'gender' => $this->gender,
            'date_of_birth' => $this->date_of_birth?->toDateString(),
            'national_id' => $this->national_id,
            'nationality' => $this->nationality,
            'marital_status' => $this->marital_status,
            'phone' => $this->phone,
            'email' => $this->email,
            'address' => $this->address,
            'emergency_contact_name' => $this->emergency_contact_name,
            'emergency_contact_phone' => $this->emergency_contact_phone,
            'emergency_contact_relationship' => $this->emergency_contact_relationship,
            'tin' => $this->tin,
            'employee_type' => $this->employee_type,
            'employee_type_label' => $this->employee_type_label,
            'department' => $this->department,
            'job_title' => $this->job_title,
            'qualification' => $this->qualification,
            'employment_type' => $this->employment_type,
            'employment_type_label' => $this->employment_type_label,
            'salary' => $this->salary !== null ? number_format((float) $this->salary, 2, '.', '') : '0.00',
            'salary_currency' => $this->salary_currency ?: 'UGX',
            'pay_frequency' => $this->pay_frequency ?? 'monthly',
            'bank_name' => $this->bank_name,
            'bank_account_number' => $this->bank_account_number,
            'hire_date' => $this->hire_date?->toDateString(),
            'status' => $this->status,
            'notes' => $this->notes,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
