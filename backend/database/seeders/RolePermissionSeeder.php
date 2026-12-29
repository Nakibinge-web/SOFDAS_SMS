<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class RolePermissionSeeder extends Seeder
{
    public function run(): void
    {
        $now = now();

        $permissions = [
            // Users & RBAC
            ['name' => 'users.view', 'module' => 'users', 'display_name' => 'View Users', 'description' => 'View user accounts and profiles.'],
            ['name' => 'users.create', 'module' => 'users', 'display_name' => 'Create Users', 'description' => 'Create new user accounts.'],
            ['name' => 'users.update', 'module' => 'users', 'display_name' => 'Update Users', 'description' => 'Update user details and status.'],
            ['name' => 'users.delete', 'module' => 'users', 'display_name' => 'Delete Users', 'description' => 'Deactivate or remove user accounts.'],
            ['name' => 'roles.manage', 'module' => 'roles', 'display_name' => 'Manage Roles & Permissions', 'description' => 'Create custom roles and assign permissions.'],
            ['name' => 'permissions.view', 'module' => 'roles', 'display_name' => 'View Permissions', 'description' => 'List available system permissions.'],

            // Students
            ['name' => 'students.view', 'module' => 'students', 'display_name' => 'View Students', 'description' => 'View student profiles and stream assignments.'],
            ['name' => 'students.create', 'module' => 'students', 'display_name' => 'Create Students', 'description' => 'Register new students.'],
            ['name' => 'students.update', 'module' => 'students', 'display_name' => 'Update Students', 'description' => 'Update student records and subject enrollments.'],
            ['name' => 'students.delete', 'module' => 'students', 'display_name' => 'Delete Students', 'description' => 'Deactivate or remove student records.'],

            // Staff
            ['name' => 'staff.view', 'module' => 'staff', 'display_name' => 'View Staff', 'description' => 'View teaching and non-teaching staff records.'],
            ['name' => 'staff.create', 'module' => 'staff', 'display_name' => 'Create Staff', 'description' => 'Register new teaching or non-teaching staff.'],
            ['name' => 'staff.update', 'module' => 'staff', 'display_name' => 'Update Staff', 'description' => 'Update staff profiles and categories.'],
            ['name' => 'staff.delete', 'module' => 'staff', 'display_name' => 'Delete Staff', 'description' => 'Deactivate or remove staff records.'],

            // Employees (School-wide HR directory, non-system users)
            ['name' => 'employees.view', 'module' => 'employees', 'display_name' => 'View Employees', 'description' => 'View school-wide employee directory and compensation info.'],
            ['name' => 'employees.create', 'module' => 'employees', 'display_name' => 'Create Employees', 'description' => 'Register new school employees without system user accounts.'],
            ['name' => 'employees.update', 'module' => 'employees', 'display_name' => 'Update Employees', 'description' => 'Update employee personal info, TIN, type, salary, and status.'],
            ['name' => 'employees.delete', 'module' => 'employees', 'display_name' => 'Delete Employees', 'description' => 'Remove employee records from the school directory.'],

            // Teachers
            ['name' => 'teachers.view', 'module' => 'teachers', 'display_name' => 'View Teachers', 'description' => 'View teacher profiles and assignments.'],
            ['name' => 'teachers.create', 'module' => 'teachers', 'display_name' => 'Create Teachers', 'description' => 'Register new teachers.'],
            ['name' => 'teachers.update', 'module' => 'teachers', 'display_name' => 'Update Teachers', 'description' => 'Update teacher records.'],
            ['name' => 'teachers.delete', 'module' => 'teachers', 'display_name' => 'Delete Teachers', 'description' => 'Deactivate or remove teacher records.'],
            ['name' => 'teachers.assign', 'module' => 'teachers', 'display_name' => 'Assign Teachers', 'description' => 'Assign teachers to subjects and streams.'],

            // Academic Structure (Academic Years, Terms, Classes, Streams, Subjects, Grading, Calendar)
            ['name' => 'academic.view', 'module' => 'academics', 'display_name' => 'View Academic Structure', 'description' => 'View academic years, terms, and school academic structure.'],
            ['name' => 'academic.manage', 'module' => 'academics', 'display_name' => 'Configure Academic Structure', 'description' => 'Create and configure academic years, terms, and school academic structure.'],
            ['name' => 'calendar.view', 'module' => 'academics', 'display_name' => 'View Academic Calendar', 'description' => 'View monthly academic calendar activities and special school events.'],
            ['name' => 'calendar.manage', 'module' => 'academics', 'display_name' => 'Manage Academic Calendar', 'description' => 'Add, edit, and delete special events and activities on the academic calendar.'],
            ['name' => 'grading.view', 'module' => 'academics', 'display_name' => 'View Grading System', 'description' => 'View grading scales and grade boundaries.'],
            ['name' => 'grading.manage', 'module' => 'academics', 'display_name' => 'Manage Grading System', 'description' => 'Configure school grading scales and grade boundaries.'],
            ['name' => 'classes.view', 'module' => 'academics', 'display_name' => 'View Classes', 'description' => 'View classes and capacities.'],
            ['name' => 'classes.manage', 'module' => 'academics', 'display_name' => 'Manage Classes', 'description' => 'Create, update, and remove classes.'],
            ['name' => 'streams.view', 'module' => 'academics', 'display_name' => 'View Streams', 'description' => 'View class streams and student allocations.'],
            ['name' => 'streams.manage', 'module' => 'academics', 'display_name' => 'Manage Streams', 'description' => 'Create, update, and remove streams.'],
            ['name' => 'subjects.view', 'module' => 'academics', 'display_name' => 'View Subjects', 'description' => 'View subjects catalog.'],
            ['name' => 'subjects.manage', 'module' => 'academics', 'display_name' => 'Manage Subjects', 'description' => 'Create, update, and remove subjects.'],

            // Examinations & Results
            ['name' => 'exams.view', 'module' => 'examinations', 'display_name' => 'View Examinations', 'description' => 'View school examinations and schedules.'],
            ['name' => 'exams.manage', 'module' => 'examinations', 'display_name' => 'Manage Examinations', 'description' => 'Create, update, publish, and delete examinations.'],
            ['name' => 'results.view', 'module' => 'examinations', 'display_name' => 'View Exam Results & Report Cards', 'description' => 'View student marks, report cards, performance analytics, and academic history.'],
            ['name' => 'results.record', 'module' => 'examinations', 'display_name' => 'Record Student Marks', 'description' => 'Record and update student examination marks.'],

            // Admissions
            ['name' => 'admissions.view', 'module' => 'admissions', 'display_name' => 'View Admissions', 'description' => 'View admission applications and records.'],
            ['name' => 'admissions.create', 'module' => 'admissions', 'display_name' => 'Create Admissions', 'description' => 'Submit new admission applications.'],
            ['name' => 'admissions.review', 'module' => 'admissions', 'display_name' => 'Review Admissions', 'description' => 'Review and update admission applications.'],
            ['name' => 'admissions.approve', 'module' => 'admissions', 'display_name' => 'Approve & Enroll Admissions', 'description' => 'Approve admissions and enroll applicants as students.'],

            // Fees
            ['name' => 'fees.view', 'module' => 'fees', 'display_name' => 'View Fees', 'description' => 'View student fee balances and payment status.'],
            ['name' => 'fees.manage', 'module' => 'fees', 'display_name' => 'Manage Fees', 'description' => 'Configure and update student fee accounts.'],
            ['name' => 'fees.collect', 'module' => 'fees', 'display_name' => 'Collect Fees', 'description' => 'Record fee payments and issue receipts.'],
            ['name' => 'fees.report', 'module' => 'fees', 'display_name' => 'View Fee Reports', 'description' => 'Access fee collection and arrears reports.'],

            // Attendance & Biometrics
            ['name' => 'attendance.view', 'module' => 'attendance', 'display_name' => 'View Attendance', 'description' => 'View user attendance records.'],
            ['name' => 'attendance.record', 'module' => 'attendance', 'display_name' => 'Record Attendance', 'description' => 'Mark and update daily attendance.'],
            ['name' => 'attendance.report', 'module' => 'attendance', 'display_name' => 'View Attendance Reports', 'description' => 'Access attendance summaries and reports.'],
            ['name' => 'biometrics.view', 'module' => 'attendance', 'display_name' => 'View Biometrics Portal', 'description' => 'View enrolled fingerprint biometric records and scan logs.'],
            ['name' => 'biometrics.manage', 'module' => 'attendance', 'display_name' => 'Manage Biometrics', 'description' => 'Enroll, inspect, suspend, and remove fingerprint biometric BLOB templates.'],

            // Timetables
            ['name' => 'timetables.view', 'module' => 'timetables', 'display_name' => 'View Timetables', 'description' => 'View class and teacher timetables, school days, and period schedules.'],
            ['name' => 'timetables.manage', 'module' => 'timetables', 'display_name' => 'Manage Timetables', 'description' => 'Define school days and periods, create class timetables, and assign subjects and teachers.'],
        ];

        $permissionMap = [];
        foreach ($permissions as $perm) {
            $existing = DB::table('permissions')->where('name', $perm['name'])->first();
            if ($existing) {
                DB::table('permissions')->where('id', $existing->id)->update([
                    'module' => $perm['module'],
                    'display_name' => $perm['display_name'],
                    'description' => $perm['description'],
                    'updated_at' => $now,
                ]);
                $permissionMap[$perm['name']] = (int) $existing->id;
            } else {
                $permissionMap[$perm['name']] = (int) DB::table('permissions')->insertGetId([
                    'name' => $perm['name'],
                    'module' => $perm['module'],
                    'display_name' => $perm['display_name'],
                    'description' => $perm['description'],
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }

        $allPermissionNames = array_keys($permissionMap);

        $roles = [
            'super_admin' => [
                'display_name' => 'Super Admin',
                'description' => 'Unrestricted system administrator with full access to all modules and role definitions.',
                'is_system' => true,
                'permissions' => $allPermissionNames,
            ],
            'school_admin' => [
                'display_name' => 'School Admin',
                'description' => 'Manages daily school operations including admissions, classes, streams, teachers, students, and attendance.',
                'is_system' => true,
                'permissions' => array_values(array_diff($allPermissionNames, ['roles.manage'])),
            ],
            'bursar' => [
                'display_name' => 'Bursar',
                'description' => 'Manages student fee accounts, fee collection, receipts, and financial reports.',
                'is_system' => true,
                'permissions' => [
                    'students.view',
                    'academic.view',
                    'calendar.view',
                    'grading.view',
                    'classes.view',
                    'streams.view',
                    'admissions.view',
                    'fees.view',
                    'fees.manage',
                    'fees.collect',
                    'fees.report',
                    'employees.view',
                ],
            ],
            'teacher' => [
                'display_name' => 'Teacher',
                'description' => 'Teaches assigned subjects and streams and records attendance.',
                'is_system' => true,
                'permissions' => [
                    'students.view',
                    'teachers.view',
                    'academic.view',
                    'calendar.view',
                    'grading.view',
                    'exams.view',
                    'results.view',
                    'results.record',
                    'classes.view',
                    'streams.view',
                    'subjects.view',
                    'attendance.view',
                    'attendance.record',
                    'attendance.report',
                    'timetables.view',
                ],
            ],
            'student' => [
                'display_name' => 'Student',
                'description' => 'Views own academic profile, stream, subjects, fee balance, and attendance.',
                'is_system' => true,
                'permissions' => [
                    'students.view',
                    'academic.view',
                    'calendar.view',
                    'grading.view',
                    'exams.view',
                    'results.view',
                    'classes.view',
                    'streams.view',
                    'subjects.view',
                    'fees.view',
                    'attendance.view',
                    'timetables.view',
                ],
            ],
            'class_teacher' => [
                'display_name' => 'Class Teacher',
                'description' => 'Custom role for a teacher overseeing a specific stream, student welfare, and daily roll call.',
                'is_system' => false,
                'permissions' => [
                    'students.view',
                    'students.update',
                    'teachers.view',
                    'academic.view',
                    'calendar.view',
                    'grading.view',
                    'exams.view',
                    'results.view',
                    'results.record',
                    'classes.view',
                    'streams.view',
                    'subjects.view',
                    'fees.view',
                    'attendance.view',
                    'attendance.record',
                    'attendance.report',
                    'timetables.view',
                ],
            ],
        ];

        foreach ($roles as $roleName => $config) {
            $existingRole = DB::table('roles')->where('name', $roleName)->first();
            if ($existingRole) {
                DB::table('roles')->where('id', $existingRole->id)->update([
                    'display_name' => $config['display_name'],
                    'description' => $config['description'],
                    'is_system' => $config['is_system'],
                    'updated_at' => $now,
                ]);
                $roleId = (int) $existingRole->id;
            } else {
                $roleId = (int) DB::table('roles')->insertGetId([
                    'name' => $roleName,
                    'display_name' => $config['display_name'],
                    'description' => $config['description'],
                    'is_system' => $config['is_system'],
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            $targetPermissionIds = array_map(
                static fn (string $permName): int => $permissionMap[$permName],
                $config['permissions']
            );

            DB::table('role_permission')
                ->where('role_id', $roleId)
                ->whereNotIn('permission_id', $targetPermissionIds)
                ->delete();

            foreach ($targetPermissionIds as $permissionId) {
                DB::table('role_permission')->updateOrInsert(
                    ['role_id' => $roleId, 'permission_id' => $permissionId],
                    ['created_at' => $now, 'updated_at' => $now]
                );
            }
        }
    }
}
