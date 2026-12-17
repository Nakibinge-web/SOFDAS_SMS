<?php

namespace App\Policies;

use App\Models\Role;
use App\Models\Student;
use App\Models\User;

class StudentPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasPermission('students.view')
            || $user->hasAnyRole([Role::SUPER_ADMIN, Role::SCHOOL_ADMIN, Role::BURSAR, Role::TEACHER, Role::CLASS_TEACHER, Role::STUDENT]);
    }

    public function view(User $user, Student $student): bool
    {
        if ($user->hasAnyRole([Role::SUPER_ADMIN, Role::SCHOOL_ADMIN, Role::BURSAR, Role::ACCOUNTANT])) {
            return true;
        }

        $scopedIds = $user->scopedStudentIds();

        return $scopedIds === null || in_array($student->id, $scopedIds, true);
    }

    public function create(User $user): bool
    {
        return $user->hasPermission('students.create');
    }

    public function update(User $user, Student $student): bool
    {
        return $user->hasPermission('students.update');
    }

    public function delete(User $user, Student $student): bool
    {
        return $user->hasPermission('students.delete');
    }
}
