<?php

namespace App\Services;

use App\Models\Admission;
use App\Models\Attendance;
use App\Models\Role;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\Stream;
use App\Models\Student;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\User;

class DashboardService
{
    public function __construct(
        private readonly AttendanceService $attendanceService
    ) {}

    public function forUser(User $user): array
    {
        if ($user->hasAnyRole([Role::SUPER_ADMIN, Role::SCHOOL_ADMIN, Role::BURSAR, Role::ACCOUNTANT])) {
            return $this->adminDashboard();
        }

        if ($user->hasAnyRole([Role::TEACHER, Role::CLASS_TEACHER])) {
            return $this->teacherDashboard($user);
        }

        if ($user->hasRole(Role::STUDENT)) {
            return $this->studentDashboard($user);
        }

        return $this->adminDashboard();
    }

    private function adminDashboard(): array
    {
        $totalStudents = Student::query()->where('status', 'active')->count();
        $totalStaff = Staff::query()->where('status', 'active')->count();
        $teachingStaff = Staff::query()
            ->where('status', 'active')
            ->where('staff_category', Staff::CATEGORY_TEACHING)
            ->count();
        $nonTeachingStaff = Staff::query()
            ->where('status', 'active')
            ->where('staff_category', Staff::CATEGORY_NON_TEACHING)
            ->count();
        $totalTeachers = Teacher::query()->where('status', 'active')->count();
        $totalClasses = SchoolClass::query()->where('status', 'active')->count();
        $totalStreams = Stream::query()->where('status', 'active')->count();
        $totalSubjects = Subject::query()->where('status', 'active')->count();
        $pendingAdmissions = Admission::query()->whereIn('status', ['pending', 'under_review'])->count();
        $totalAdmissions = Admission::query()->count();

        $attendanceOverview = $this->attendanceService->buildReport([
            'date_from' => now()->subDays(30)->toDateString(),
            'date_to' => now()->toDateString(),
        ]);

        $recentAdmissions = Admission::query()
            ->with(['schoolClass:id,name,code', 'stream:id,name'])
            ->latest('application_date')
            ->latest('id')
            ->limit(6)
            ->get()
            ->map(fn (Admission $a) => [
                'id' => $a->id,
                'application_number' => $a->application_number,
                'full_name' => $a->full_name,
                'class_name' => $a->schoolClass?->name,
                'stream_name' => $a->stream?->name,
                'status' => $a->status,
                'application_date' => $a->application_date?->toDateString(),
            ])
            ->all();

        $recentStudents = Student::query()
            ->with(['stream.schoolClass'])
            ->latest('id')
            ->limit(6)
            ->get()
            ->map(fn (Student $s) => [
                'id' => $s->id,
                'admission_number' => $s->admission_number,
                'full_name' => $s->full_name,
                'class_name' => $s->stream?->schoolClass?->name,
                'stream_name' => $s->stream?->name,
                'status' => $s->status,
                'enrollment_date' => $s->enrollment_date?->toDateString(),
            ])
            ->all();

        return [
            'role' => 'admin',
            'metrics' => [
                'total_students' => $totalStudents,
                'total_staff' => $totalStaff,
                'teaching_staff' => $teachingStaff,
                'non_teaching_staff' => $nonTeachingStaff,
                'total_teachers' => $totalTeachers,
                'total_classes' => $totalClasses,
                'total_streams' => $totalStreams,
                'total_subjects' => $totalSubjects,
                'pending_admissions' => $pendingAdmissions,
                'total_admissions' => $totalAdmissions,
            ],
            'attendance_overview' => $attendanceOverview['summary'],
            'attendance_by_class' => $attendanceOverview['by_class'],
            'recent_admissions' => $recentAdmissions,
            'recent_students' => $recentStudents,
        ];
    }

    private function teacherDashboard(User $user): array
    {
        $teacher = Teacher::query()
            ->with(['streams.schoolClass', 'subjects'])
            ->where('user_id', $user->id)
            ->first();

        $streams = $teacher ? $teacher->streams : collect();
        $subjects = $teacher ? $teacher->subjects : collect();
        $streamIds = $streams->pluck('id')->all();

        $studentUserIds = $streamIds !== []
            ? Student::query()
                ->whereIn('stream_id', $streamIds)
                ->whereNotNull('user_id')
                ->pluck('user_id')
                ->map(fn ($id) => (int) $id)
                ->all()
            : [];

        $attendanceOverview = $this->attendanceService->buildReport([
            'date_from' => now()->subDays(30)->toDateString(),
            'date_to' => now()->toDateString(),
        ], $studentUserIds);

        return [
            'role' => 'teacher',
            'metrics' => [
                'assigned_streams' => $streams->count(),
                'assigned_subjects' => $subjects->count(),
                'assigned_students' => $streamIds !== [] ? Student::query()->whereIn('stream_id', $streamIds)->where('status', 'active')->count() : 0,
            ],
            'assigned_streams' => $streams->map(fn (Stream $s) => [
                'id' => $s->id,
                'name' => $s->name,
                'class_name' => $s->schoolClass?->name,
                'class_code' => $s->schoolClass?->code,
                'room' => $s->room,
                'is_class_teacher' => (bool) ($s->pivot?->is_class_teacher ?? false),
            ])->values()->all(),
            'assigned_subjects' => $subjects->map(fn (Subject $s) => [
                'id' => $s->id,
                'name' => $s->name,
                'code' => $s->code,
                'department' => $s->department,
            ])->values()->all(),
            'attendance_overview' => $attendanceOverview['summary'],
        ];
    }

    private function studentDashboard(User $user): array
    {
        $student = Student::query()
            ->with(['stream.schoolClass', 'subjects'])
            ->where('user_id', $user->id)
            ->first();

        $attendanceSummary = $this->attendanceService->buildReport([], [$user->id])['summary'];

        $recentAttendance = Attendance::query()
            ->with(['stream.schoolClass', 'subject'])
            ->where('user_id', $user->id)
            ->orderByDesc('attendance_date')
            ->limit(10)
            ->get()
            ->map(fn (Attendance $a) => [
                'id' => $a->id,
                'attendance_date' => $a->attendance_date?->toDateString(),
                'session' => $a->session,
                'status' => $a->status,
                'subject_name' => $a->subject?->name,
                'remarks' => $a->remarks,
            ])
            ->all();

        return [
            'role' => 'student',
            'student' => $student ? [
                'id' => $student->id,
                'admission_number' => $student->admission_number,
                'full_name' => $student->full_name,
                'gender' => $student->gender,
                'class_name' => $student->stream?->schoolClass?->name,
                'stream_name' => $student->stream?->name,
                'status' => $student->status,
                'photo_url' => $student->photo_url,
            ] : null,
            'subjects' => $student
                ? $student->subjects->map(fn (Subject $s) => [
                    'id' => $s->id,
                    'name' => $s->name,
                    'code' => $s->code,
                    'department' => $s->department,
                ])->values()->all()
                : [],
            'attendance_summary' => $attendanceSummary,
            'recent_attendance' => $recentAttendance,
        ];
    }
}
