<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Employee extends Model
{
    use SoftDeletes;

    public const EMPLOYMENT_FULL_TIME = 'full_time';

    public const EMPLOYMENT_PART_TIME = 'part_time';

    public const EMPLOYMENT_TYPES = [
        self::EMPLOYMENT_FULL_TIME => 'Full Time',
        self::EMPLOYMENT_PART_TIME => 'Part Time',
    ];

    public const EMPLOYEE_TYPES = [
        'teacher' => 'Teacher',
        'administrator' => 'Administrator',
        'accountant' => 'Accountant / Bursar',
        'librarian' => 'Librarian',
        'lab_technician' => 'Lab Technician',
        'nurse' => 'School Nurse',
        'counselor' => 'Counselor',
        'ict_support' => 'ICT Support',
        'security' => 'Security',
        'cleaner' => 'Cleaner / Janitor',
        'driver' => 'Driver',
        'catering' => 'Catering / Kitchen',
        'maintenance' => 'Maintenance / Grounds',
        'support_staff' => 'Support Staff',
    ];

    public const PAY_FREQUENCIES = [
        'monthly' => 'Monthly',
        'biweekly' => 'Bi-Weekly',
        'weekly' => 'Weekly',
        'hourly' => 'Hourly',
    ];

    public const STATUSES = [
        'active',
        'on_leave',
        'suspended',
        'terminated',
        'inactive',
    ];

    protected $table = 'employees';

    protected $fillable = [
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

    protected function casts(): array
    {
        return [
            'date_of_birth' => 'date',
            'hire_date' => 'date',
            'salary' => 'decimal:2',
        ];
    }

    public function getFullNameAttribute(): string
    {
        return trim(implode(' ', array_filter([
            $this->first_name,
            $this->middle_name,
            $this->last_name,
        ])));
    }

    public function getEmployeeTypeLabelAttribute(): string
    {
        $key = strtolower((string) $this->employee_type);

        return self::EMPLOYEE_TYPES[$key] ?? ucwords(str_replace('_', ' ', (string) $this->employee_type));
    }

    public function getEmploymentTypeLabelAttribute(): string
    {
        return self::EMPLOYMENT_TYPES[$this->employment_type] ?? ucwords(str_replace('_', ' ', (string) $this->employment_type));
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', 'active');
    }
}
