<?php

use App\Http\Controllers\Api\V1\AcademicCalendarController;
use App\Http\Controllers\Api\V1\AcademicTermController;
use App\Http\Controllers\Api\V1\AcademicYearController;
use App\Http\Controllers\Api\V1\AdmissionController;
use App\Http\Controllers\Api\V1\AttendanceController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\BiometricController;
use App\Http\Controllers\Api\V1\EmployeeController;
use App\Http\Controllers\Api\V1\ExaminationController;
use App\Http\Controllers\Api\V1\ExamResultController;
use App\Http\Controllers\Api\V1\FeeController;
use App\Http\Controllers\Api\V1\GradingScaleController;
use App\Http\Controllers\Api\V1\GuardianController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\PaymentController;
use App\Http\Controllers\Api\V1\ReportController;
use App\Http\Controllers\Api\V1\SchoolClassController;
use App\Http\Controllers\Api\V1\StaffController;
use App\Http\Controllers\Api\V1\StudentController;
use App\Http\Controllers\Api\V1\SubjectController;
use App\Http\Controllers\Api\V1\TeacherController;
use App\Http\Controllers\Api\V1\TimetableController;
use App\Http\Controllers\Api\V1\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->middleware('throttle:api')->group(function (): void {
    Route::get('/health', HealthController::class);

    // Public Auth Routes (stricter rate limit)
    Route::prefix('auth')->middleware('throttle:auth')->group(function (): void {
        Route::post('/login', [AuthController::class, 'login']);
        Route::post('/forgot-password', [AuthController::class, 'forgotPassword']);
        Route::post('/reset-password', [AuthController::class, 'resetPassword']);
    });

    // Public Student Admission Portal Routes
    Route::prefix('portal/admission')->group(function (): void {
        Route::get('/options', [AdmissionController::class, 'portalOptions']);
        Route::post('/', [AdmissionController::class, 'submitPortal'])->middleware('throttle:auth');
    });

    // Protected Routes (Sanctum + active account enforcement)
    Route::middleware(['auth:sanctum', 'active'])->group(function (): void {
        // Authenticated User Session & Profile
        Route::prefix('auth')->group(function (): void {
            Route::post('/logout', [AuthController::class, 'logout']);
            Route::get('/me', [AuthController::class, 'me']);
            Route::put('/profile', [AuthController::class, 'updateProfile']);
            Route::put('/change-password', [AuthController::class, 'changePassword']);
        });

        // Users, Roles & Permissions
        Route::prefix('users')->group(function (): void {
            Route::get('/roles', [UserController::class, 'roles'])->middleware('permission:users.view,roles.manage,staff.create,staff.update,teachers.update');
            Route::get('/permissions', [UserController::class, 'permissions'])->middleware('permission:users.view,roles.manage');
            Route::get('/', [UserController::class, 'index'])->middleware('permission:users.view');
            Route::post('/', [UserController::class, 'store'])->middleware('permission:users.create');
            Route::get('/{user}', [UserController::class, 'show'])->middleware('permission:users.view');
            Route::put('/{user}', [UserController::class, 'update'])->middleware('permission:users.update');
            Route::patch('/{user}/toggle-status', [UserController::class, 'toggleStatus'])->middleware('permission:users.update');
            Route::put('/{user}/roles', [UserController::class, 'syncRoles'])->middleware('permission:roles.manage,users.update');
            Route::delete('/{user}', [UserController::class, 'destroy'])->middleware('permission:users.delete');
        });

        // Students
        Route::prefix('students')->group(function (): void {
            Route::get('/', [StudentController::class, 'index'])->middleware('permission:students.view');
            Route::post('/', [StudentController::class, 'store'])->middleware('permission:students.create');
            Route::post('/import-csv', [StudentController::class, 'importCsv'])->middleware('permission:students.import,students.create');
            Route::get('/{student}', [StudentController::class, 'show'])->middleware('permission:students.view');
            Route::put('/{student}', [StudentController::class, 'update'])->middleware('permission:students.update');
            Route::delete('/{student}', [StudentController::class, 'destroy'])->middleware('permission:students.delete');
            Route::post('/{student}/photo', [StudentController::class, 'uploadPhoto'])->middleware('permission:students.update');
            Route::get('/{student}/academic-history', [StudentController::class, 'academicHistory'])->middleware('permission:students.view');
            Route::post('/{student}/guardians', [StudentController::class, 'attachGuardians'])->middleware('permission:students.update');
            Route::delete('/{student}/guardians/{guardian}', [StudentController::class, 'detachGuardian'])->middleware('permission:students.update');
        });

        // Parents / Guardians
        Route::prefix('parents')->group(function (): void {
            Route::get('/', [GuardianController::class, 'index'])->middleware('permission:parents.view');
            Route::post('/', [GuardianController::class, 'store'])->middleware('permission:parents.manage');
            Route::get('/{parent}', [GuardianController::class, 'show'])->middleware('permission:parents.view');
            Route::put('/{parent}', [GuardianController::class, 'update'])->middleware('permission:parents.manage');
            Route::delete('/{parent}', [GuardianController::class, 'destroy'])->middleware('permission:parents.manage');
            Route::get('/{parent}/children', [GuardianController::class, 'children'])->middleware('permission:parents.view');
        });

        // Staff
        Route::prefix('staff')->group(function (): void {
            Route::get('/', [StaffController::class, 'index'])->middleware('permission:staff.view');
            Route::post('/', [StaffController::class, 'store'])->middleware('permission:staff.create');
            Route::get('/{staff}', [StaffController::class, 'show'])->middleware('permission:staff.view');
            Route::put('/{staff}', [StaffController::class, 'update'])->middleware('permission:staff.update');
            Route::patch('/{staff}/toggle-status', [StaffController::class, 'toggleStatus'])->middleware('permission:staff.update');
            Route::delete('/{staff}', [StaffController::class, 'destroy'])->middleware('permission:staff.delete');
        });

        // Employees (School-wide HR Directory — not system users)
        Route::prefix('employees')->group(function (): void {
            Route::get('/summary', [EmployeeController::class, 'summary'])->middleware('permission:employees.view,staff.view');
            Route::get('/', [EmployeeController::class, 'index'])->middleware('permission:employees.view,staff.view');
            Route::post('/', [EmployeeController::class, 'store'])->middleware('permission:employees.create,staff.create');
            Route::get('/{employee}', [EmployeeController::class, 'show'])->middleware('permission:employees.view,staff.view');
            Route::put('/{employee}', [EmployeeController::class, 'update'])->middleware('permission:employees.update,staff.update');
            Route::patch('/{employee}/toggle-status', [EmployeeController::class, 'toggleStatus'])->middleware('permission:employees.update,staff.update');
            Route::delete('/{employee}', [EmployeeController::class, 'destroy'])->middleware('permission:employees.delete,staff.delete');
        });

        // Teachers & Assignments
        Route::prefix('teachers')->group(function (): void {
            Route::get('/', [TeacherController::class, 'index'])->middleware('permission:teachers.view,staff.view');
            Route::get('/{teacher}', [TeacherController::class, 'show'])->middleware('permission:teachers.view,staff.view');
            Route::put('/{teacher}', [TeacherController::class, 'update'])->middleware('permission:teachers.update,staff.update');
            Route::delete('/{teacher}', [TeacherController::class, 'destroy'])->middleware('permission:teachers.delete,staff.delete');
            Route::get('/{teacher}/assignments', [TeacherController::class, 'assignments'])->middleware('permission:teachers.view,staff.view');
            Route::put('/{teacher}/assignments', [TeacherController::class, 'syncAssignments'])->middleware('permission:teachers.assign');
            Route::post('/{teacher}/streams', [TeacherController::class, 'assignStream'])->middleware('permission:teachers.assign');
            Route::delete('/{teacher}/streams/{stream}', [TeacherController::class, 'removeStream'])->middleware('permission:teachers.assign');
            Route::post('/{teacher}/subjects', [TeacherController::class, 'assignSubject'])->middleware('permission:teachers.assign');
            Route::delete('/{teacher}/subjects/{subject}', [TeacherController::class, 'removeSubject'])->middleware('permission:teachers.assign');
        });

        // Admissions
        Route::prefix('admissions')->group(function (): void {
            Route::get('/', [AdmissionController::class, 'index'])->middleware('permission:admissions.view');
            Route::get('/pending-count', [AdmissionController::class, 'pendingCount'])->middleware('permission:admissions.view');
            Route::post('/', [AdmissionController::class, 'store'])->middleware('permission:admissions.create');
            Route::get('/{admission}', [AdmissionController::class, 'show'])->middleware('permission:admissions.view');
            Route::get('/{admission}/documents/{index}', [AdmissionController::class, 'document'])
                ->whereNumber('index')
                ->middleware('permission:admissions.view');
            Route::put('/{admission}', [AdmissionController::class, 'update'])->middleware('permission:admissions.review,admissions.approve');
            Route::post('/{admission}/enroll', [AdmissionController::class, 'enroll'])->middleware('permission:admissions.approve');
            Route::delete('/{admission}', [AdmissionController::class, 'destroy'])->middleware('permission:admissions.approve');
        });

        // Academic Structure Overview
        Route::get('/academic-structure', [AcademicYearController::class, 'structure'])
            ->middleware('permission:academic.view,classes.view,subjects.view');

        // Academic Years
        Route::prefix('academic-years')->group(function (): void {
            Route::get('/', [AcademicYearController::class, 'index'])->middleware('permission:academic.view,classes.view,students.view,admissions.view');
            Route::post('/', [AcademicYearController::class, 'store'])->middleware('permission:academic.manage,classes.manage');
            Route::get('/{academicYear}', [AcademicYearController::class, 'show'])->middleware('permission:academic.view,classes.view,students.view');
            Route::put('/{academicYear}', [AcademicYearController::class, 'update'])->middleware('permission:academic.manage,classes.manage');
            Route::patch('/{academicYear}/set-current', [AcademicYearController::class, 'setCurrent'])->middleware('permission:academic.manage,classes.manage');
            Route::post('/{academicYear}/assign-students', [AcademicYearController::class, 'assignStudents'])->middleware('permission:academic.manage,students.update');
            Route::delete('/{academicYear}', [AcademicYearController::class, 'destroy'])->middleware('permission:academic.manage,classes.manage');
        });

        // Academic Terms (strictly 3 terms per academic year: First Term, Second Term, Third Term)
        Route::prefix('terms')->group(function (): void {
            Route::get('/', [AcademicTermController::class, 'index'])->middleware('permission:academic.view,classes.view,students.view');
            Route::post('/', [AcademicTermController::class, 'store'])->middleware('permission:academic.manage,classes.manage');
            Route::put('/{term}', [AcademicTermController::class, 'update'])->middleware('permission:academic.manage,classes.manage');
            Route::patch('/{term}/set-current', [AcademicTermController::class, 'setCurrent'])->middleware('permission:academic.manage,classes.manage');
            Route::delete('/{term}', [AcademicTermController::class, 'destroy'])->middleware('permission:academic.manage,classes.manage');
        });

        // Academic Calendar (monthly days & special events CRUD)
        Route::prefix('academic-calendar')->group(function (): void {
            Route::get('/upcoming', [AcademicCalendarController::class, 'upcoming'])->middleware('permission:calendar.view,academic.view');
            Route::get('/', [AcademicCalendarController::class, 'index'])->middleware('permission:calendar.view,academic.view');
            Route::post('/', [AcademicCalendarController::class, 'store'])->middleware('permission:calendar.manage,academic.manage');
            Route::get('/{academicCalendarEvent}', [AcademicCalendarController::class, 'show'])->middleware('permission:calendar.view,academic.view');
            Route::put('/{academicCalendarEvent}', [AcademicCalendarController::class, 'update'])->middleware('permission:calendar.manage,academic.manage');
            Route::delete('/{academicCalendarEvent}', [AcademicCalendarController::class, 'destroy'])->middleware('permission:calendar.manage,academic.manage');
        });

        // Grading System
        Route::prefix('grading-scales')->group(function (): void {
            Route::get('/', [GradingScaleController::class, 'index'])->middleware('permission:grading.view,academic.view,exams.view,classes.view');
            Route::post('/', [GradingScaleController::class, 'store'])->middleware('permission:grading.manage,academic.manage,exams.manage,classes.manage');
            Route::post('/evaluate', [GradingScaleController::class, 'evaluate'])->middleware('permission:grading.view,academic.view,exams.view,classes.view');
            Route::get('/{gradingScale}', [GradingScaleController::class, 'show'])->middleware('permission:grading.view,academic.view,exams.view,classes.view');
            Route::put('/{gradingScale}', [GradingScaleController::class, 'update'])->middleware('permission:grading.manage,academic.manage,exams.manage,classes.manage');
            Route::patch('/{gradingScale}/set-default', [GradingScaleController::class, 'setDefault'])->middleware('permission:grading.manage,academic.manage,exams.manage,classes.manage');
            Route::delete('/{gradingScale}', [GradingScaleController::class, 'destroy'])->middleware('permission:grading.manage,academic.manage,exams.manage,classes.manage');
        });

        // Classes, Streams & Enrollments
        Route::prefix('classes')->group(function (): void {
            Route::get('/', [SchoolClassController::class, 'index'])->middleware('permission:classes.view,academic.view');
            Route::post('/', [SchoolClassController::class, 'store'])->middleware('permission:classes.manage,academic.manage');
            Route::get('/{schoolClass}', [SchoolClassController::class, 'show'])->middleware('permission:classes.view,academic.view');
            Route::put('/{schoolClass}', [SchoolClassController::class, 'update'])->middleware('permission:classes.manage,academic.manage');
            Route::delete('/{schoolClass}', [SchoolClassController::class, 'destroy'])->middleware('permission:classes.manage,academic.manage');
            Route::post('/{schoolClass}/streams', [SchoolClassController::class, 'addStream'])->middleware('permission:streams.manage,classes.manage,academic.manage');
            Route::delete('/streams/{stream}', [SchoolClassController::class, 'deleteStream'])->middleware('permission:streams.manage,classes.manage,academic.manage');
            Route::post('/{schoolClass}/enroll', [SchoolClassController::class, 'enrollStudent'])->middleware('permission:classes.manage,academic.manage,students.update');
        });

        // Subjects
        Route::prefix('subjects')->group(function (): void {
            Route::get('/', [SubjectController::class, 'index'])->middleware('permission:subjects.view,academic.view');
            Route::post('/', [SubjectController::class, 'store'])->middleware('permission:subjects.manage,academic.manage');
            Route::get('/{subject}', [SubjectController::class, 'show'])->middleware('permission:subjects.view,academic.view');
            Route::put('/{subject}', [SubjectController::class, 'update'])->middleware('permission:subjects.manage,academic.manage');
            Route::delete('/{subject}', [SubjectController::class, 'destroy'])->middleware('permission:subjects.manage,academic.manage');
        });

        // Attendance & Fingerprint Biometric Check-In/Out
        Route::prefix('attendance')->group(function (): void {
            Route::get('/biometric/live', [BiometricController::class, 'live'])->middleware('permission:attendance.view,biometrics.view');
            Route::post('/biometric/scan', [BiometricController::class, 'scan'])->middleware('permission:attendance.record,biometrics.manage');
            Route::post('/biometric/reset-midnight', [BiometricController::class, 'resetMidnight'])->middleware('permission:biometrics.manage,attendance.record');
            Route::get('/', [AttendanceController::class, 'index'])->middleware('permission:attendance.view');
            Route::post('/', [AttendanceController::class, 'store'])->middleware('permission:attendance.record');
            Route::put('/{attendance}', [AttendanceController::class, 'update'])->middleware('permission:attendance.record');
            Route::get('/student/{student}', [AttendanceController::class, 'studentHistory'])->middleware('permission:attendance.view');
            Route::get('/report', [AttendanceController::class, 'report'])->middleware('permission:attendance.report,attendance.view');
        });

        // Biometrics Record Portal (BLOB storage linked to students & staff)
        Route::prefix('biometrics')->group(function (): void {
            Route::get('/summary', [BiometricController::class, 'summary'])->middleware('permission:biometrics.view,attendance.view');
            Route::get('/candidates', [BiometricController::class, 'candidates'])->middleware('permission:biometrics.view,biometrics.manage,attendance.record');
            Route::get('/', [BiometricController::class, 'index'])->middleware('permission:biometrics.view,attendance.view');
            Route::post('/', [BiometricController::class, 'store'])->middleware('permission:biometrics.manage,attendance.record');
            Route::get('/{biometricData}', [BiometricController::class, 'show'])->middleware('permission:biometrics.view,attendance.view');
            Route::get('/{biometricData}/blob', [BiometricController::class, 'downloadBlob'])->middleware('permission:biometrics.view,biometrics.manage');
            Route::patch('/{biometricData}/status', [BiometricController::class, 'updateStatus'])->middleware('permission:biometrics.manage');
            Route::delete('/{biometricData}', [BiometricController::class, 'destroy'])->middleware('permission:biometrics.manage');
        });

        // Fees
        Route::prefix('fees')->group(function (): void {
            Route::get('/structures', [FeeController::class, 'structures'])->middleware('permission:fees.view');
            Route::post('/structures', [FeeController::class, 'storeStructure'])->middleware('permission:fees.manage');
            Route::put('/structures/{feeStructure}', [FeeController::class, 'updateStructure'])->middleware('permission:fees.manage');
            Route::delete('/structures/{feeStructure}', [FeeController::class, 'destroyStructure'])->middleware('permission:fees.manage');
            Route::post('/assign', [FeeController::class, 'assign'])->middleware('permission:fees.manage');
            Route::get('/student-fees', [FeeController::class, 'studentFees'])->middleware('permission:fees.view');
            Route::get('/student/{student}', [FeeController::class, 'studentLedger'])->middleware('permission:fees.view');
        });

        // Payments & Receipts
        Route::prefix('payments')->group(function (): void {
            Route::get('/', [PaymentController::class, 'index'])->middleware('permission:payments.view');
            Route::post('/', [PaymentController::class, 'store'])->middleware('permission:payments.record');
            Route::get('/{payment}', [PaymentController::class, 'show'])->middleware('permission:payments.view');
            Route::get('/{payment}/receipt', [PaymentController::class, 'receipt'])->middleware('permission:payments.view');
        });

        // Examinations & Grading Scales (stored in `exams` table)
        Route::prefix('examinations')->group(function (): void {
            Route::get('/grading-scales', [ExaminationController::class, 'gradingScales'])->middleware('permission:exams.view,grading.view,academic.view');
            Route::post('/grading-scales', [ExaminationController::class, 'storeGradingScale'])->middleware('permission:exams.manage,grading.manage,academic.manage');
            Route::get('/', [ExaminationController::class, 'index'])->middleware('permission:exams.view,results.view,academic.view');
            Route::post('/', [ExaminationController::class, 'store'])->middleware('permission:exams.manage,academic.manage');
            Route::get('/{examination}', [ExaminationController::class, 'show'])->middleware('permission:exams.view,results.view,academic.view');
            Route::put('/{examination}', [ExaminationController::class, 'update'])->middleware('permission:exams.manage,academic.manage');
            Route::delete('/{examination}', [ExaminationController::class, 'destroy'])->middleware('permission:exams.manage,academic.manage');
        });

        // Results, Report Cards & Performance
        Route::prefix('results')->group(function (): void {
            Route::get('/', [ExamResultController::class, 'index'])->middleware('permission:results.view,exams.view,academic.view');
            Route::post('/', [ExamResultController::class, 'store'])->middleware('permission:results.record,exams.manage');
            Route::get('/report-card/{examination}/{student}', [ExamResultController::class, 'reportCard'])->middleware('permission:results.view,exams.view,students.view');
            Route::get('/performance', [ExamResultController::class, 'performance'])->middleware('permission:results.view,exams.view,academic.view');
        });

        // Timetables
        Route::prefix('timetables')->group(function (): void {
            Route::get('/config', [TimetableController::class, 'config'])->middleware('permission:timetables.view,academic.view');
            Route::get('/days', [TimetableController::class, 'days'])->middleware('permission:timetables.view,academic.view');
            Route::put('/days', [TimetableController::class, 'syncDays'])->middleware('permission:timetables.manage,academic.manage');
            Route::patch('/days/{day}', [TimetableController::class, 'updateDay'])->middleware('permission:timetables.manage,academic.manage');
            Route::get('/periods', [TimetableController::class, 'periods'])->middleware('permission:timetables.view,academic.view');
            Route::post('/periods', [TimetableController::class, 'storePeriod'])->middleware('permission:timetables.manage,academic.manage');
            Route::put('/periods/{period}', [TimetableController::class, 'updatePeriod'])->middleware('permission:timetables.manage,academic.manage');
            Route::delete('/periods/{period}', [TimetableController::class, 'deletePeriod'])->middleware('permission:timetables.manage,academic.manage');
            Route::post('/check-conflicts', [TimetableController::class, 'checkConflicts'])->middleware('permission:timetables.manage,academic.manage,timetables.view');
            Route::post('/bulk', [TimetableController::class, 'bulkStore'])->middleware('permission:timetables.manage,academic.manage');
            Route::get('/class/{schoolClass}', [TimetableController::class, 'byClass'])->middleware('permission:timetables.view,academic.view');
            Route::get('/teacher/{teacher}', [TimetableController::class, 'byTeacher'])->middleware('permission:timetables.view,academic.view');
            Route::get('/', [TimetableController::class, 'index'])->middleware('permission:timetables.view,academic.view');
            Route::post('/', [TimetableController::class, 'store'])->middleware('permission:timetables.manage,academic.manage');
            Route::put('/{timetable}', [TimetableController::class, 'update'])->middleware('permission:timetables.manage,academic.manage');
            Route::delete('/{timetable}', [TimetableController::class, 'destroy'])->middleware('permission:timetables.manage,academic.manage');
        });

        // Reports & Dashboards
        Route::prefix('reports')->group(function (): void {
            Route::get('/dashboard', [ReportController::class, 'dashboard']);
            Route::get('/attendance', [ReportController::class, 'attendance'])->middleware('permission:attendance.report,attendance.view');
            Route::get('/fees', [ReportController::class, 'fees'])->middleware('permission:fees.report,fees.view');
            Route::get('/audit-logs', [ReportController::class, 'auditLogs'])->middleware('permission:audit.view');
        });
    });
});
