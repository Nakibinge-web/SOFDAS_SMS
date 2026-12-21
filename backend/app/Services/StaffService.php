<?php

namespace App\Services;

use App\Models\Role;
use App\Models\Staff;
use App\Models\Teacher;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class StaffService
{
    public function __construct(private readonly AuditService $audit) {}

    public function generateStaffNumber(): string
    {
        $year = now()->format('Y');
        $prefix = "STF-{$year}-";

        $latest = Staff::withTrashed()
            ->where('staff_number', 'like', "{$prefix}%")
            ->orderByDesc('staff_number')
            ->value('staff_number');

        $next = 1;
        if ($latest) {
            $parts = explode('-', $latest);
            $next = ((int) end($parts)) + 1;
        }

        return sprintf('%s%04d', $prefix, $next);
    }

    public function generateEmployeeNumber(): string
    {
        $year = now()->format('Y');
        $prefix = "TCH-{$year}-";

        $latest = Teacher::withTrashed()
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

    public function create(array $data): Staff
    {
        return DB::transaction(function () use ($data): Staff {
            $user = User::query()->create([
                'name' => trim($data['first_name'].' '.$data['last_name']),
                'email' => strtolower(trim($data['email'])),
                'phone' => $data['phone'] ?? null,
                'password' => Hash::make($data['password'] ?? 'Password@123'),
                'status' => $data['status'] ?? 'active',
            ]);

            $roleNames = $data['roles'] ?? [Role::TEACHER];
            $roleIds = Role::query()->whereIn('name', $roleNames)->pluck('id')->all();
            $user->roles()->sync($roleIds);

            $defaultCategory = in_array(Role::TEACHER, $roleNames, true)
                ? Staff::CATEGORY_TEACHING
                : Staff::CATEGORY_NON_TEACHING;

            $category = $data['staff_category'] ?? $defaultCategory;

            $staff = Staff::query()->create([
                'user_id' => $user->id,
                'staff_number' => $data['staff_number'] ?? $this->generateStaffNumber(),
                'staff_category' => $category,
                'first_name' => trim($data['first_name']),
                'last_name' => trim($data['last_name']),
                'gender' => $data['gender'] ?? null,
                'date_of_birth' => $data['date_of_birth'] ?? null,
                'phone' => $data['phone'] ?? null,
                'address' => $data['address'] ?? null,
                'department' => $data['department'] ?? null,
                'designation' => $data['designation'] ?? null,
                'qualification' => $data['qualification'] ?? null,
                'employment_type' => $data['employment_type'] ?? 'full_time',
                'hire_date' => $data['hire_date'] ?? now()->toDateString(),
                'salary' => $data['salary'] ?? null,
                'status' => $data['status'] ?? 'active',
            ]);

            if ($category === Staff::CATEGORY_TEACHING) {
                Teacher::query()->updateOrCreate(
                    ['user_id' => $user->id],
                    [
                        'employee_number' => $this->generateEmployeeNumber(),
                        'first_name' => $staff->first_name,
                        'last_name' => $staff->last_name,
                        'gender' => $staff->gender,
                        'date_of_birth' => $staff->date_of_birth,
                        'phone' => $staff->phone,
                        'email' => $user->email,
                        'address' => $staff->address,
                        'department' => $staff->department,
                        'specialization' => $staff->designation,
                        'qualification' => $staff->qualification,
                        'employment_type' => $staff->employment_type,
                        'hire_date' => $staff->hire_date,
                        'salary' => $staff->salary,
                        'status' => $staff->status,
                    ]
                );
            }

            $this->audit->log('staff.created', $staff, null, $staff->toArray());

            return $staff->load(['user.roles', 'user.teacher.subjects', 'user.teacher.streams.schoolClass']);
        });
    }

    public function update(Staff $staff, array $data): Staff
    {
        return DB::transaction(function () use ($staff, $data): Staff {
            $old = $staff->toArray();

            $staff->fill(array_intersect_key($data, array_flip([
                'staff_category',
                'first_name',
                'last_name',
                'gender',
                'date_of_birth',
                'phone',
                'address',
                'department',
                'designation',
                'qualification',
                'employment_type',
                'hire_date',
                'salary',
                'status',
            ])));
            $staff->save();

            if ($staff->user) {
                $userUpdates = [
                    'name' => trim($staff->first_name.' '.$staff->last_name),
                    'phone' => $staff->phone,
                    'status' => $staff->status,
                ];

                if (! empty($data['email'])) {
                    $userUpdates['email'] = strtolower(trim((string) $data['email']));
                }

                if (! empty($data['password'])) {
                    $userUpdates['password'] = Hash::make((string) $data['password']);
                }

                $staff->user->update($userUpdates);

                if (! empty($data['roles']) && is_array($data['roles'])) {
                    $roleIds = Role::query()->whereIn('name', $data['roles'])->pluck('id')->all();
                    $staff->user->roles()->sync($roleIds);
                }

                if ($staff->status !== 'active') {
                    $staff->user->tokens()->delete();
                }

                if ($staff->staff_category === Staff::CATEGORY_TEACHING) {
                    $existingTeacher = Teacher::withTrashed()->where('user_id', $staff->user_id)->first();
                    $specialization = array_key_exists('specialization', $data)
                        ? $data['specialization']
                        : $staff->designation;

                    if ($existingTeacher) {
                        if ($existingTeacher->trashed()) {
                            $existingTeacher->restore();
                        }
                        $existingTeacher->update([
                            'first_name' => $staff->first_name,
                            'last_name' => $staff->last_name,
                            'gender' => $staff->gender,
                            'date_of_birth' => $staff->date_of_birth,
                            'phone' => $staff->phone,
                            'email' => $staff->user->email,
                            'address' => $staff->address,
                            'department' => $staff->department,
                            'specialization' => $specialization,
                            'qualification' => $staff->qualification,
                            'employment_type' => $staff->employment_type,
                            'hire_date' => $staff->hire_date,
                            'salary' => $staff->salary,
                            'status' => $staff->status,
                        ]);
                    } else {
                        Teacher::query()->create([
                            'user_id' => $staff->user_id,
                            'employee_number' => $this->generateEmployeeNumber(),
                            'first_name' => $staff->first_name,
                            'last_name' => $staff->last_name,
                            'gender' => $staff->gender,
                            'date_of_birth' => $staff->date_of_birth,
                            'phone' => $staff->phone,
                            'email' => $staff->user->email,
                            'address' => $staff->address,
                            'department' => $staff->department,
                            'specialization' => $specialization,
                            'qualification' => $staff->qualification,
                            'employment_type' => $staff->employment_type,
                            'hire_date' => $staff->hire_date,
                            'salary' => $staff->salary,
                            'status' => $staff->status,
                        ]);
                    }
                } else {
                    Teacher::query()
                        ->where('user_id', $staff->user_id)
                        ->get()
                        ->each(function (Teacher $teacher): void {
                            $teacher->update(['status' => 'inactive']);
                            $teacher->delete();
                        });
                }
            }

            $this->audit->log('staff.updated', $staff, $old, $staff->toArray());

            return $staff->fresh(['user.roles', 'user.teacher.subjects', 'user.teacher.streams.schoolClass']);
        });
    }

    public function delete(Staff $staff): void
    {
        DB::transaction(function () use ($staff): void {
            $old = $staff->toArray();

            $staff->update(['status' => 'inactive']);

            if ($staff->user) {
                $staff->user->update(['status' => 'inactive']);
                $staff->user->tokens()->delete();
            }

            Teacher::query()
                ->where('user_id', $staff->user_id)
                ->get()
                ->each(function (Teacher $teacher): void {
                    $teacher->update(['status' => 'inactive']);
                    $teacher->delete();
                });

            $staff->delete();

            $this->audit->log('staff.deleted', $staff, $old, null);
        });
    }

    public function toggleStatus(Staff $staff): Staff
    {
        $newStatus = $staff->status === 'active' ? 'inactive' : 'active';

        return $this->update($staff, ['status' => $newStatus]);
    }
}
