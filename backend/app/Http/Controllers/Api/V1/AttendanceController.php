<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\RecordAttendanceRequest;
use App\Http\Resources\AttendanceResource;
use App\Models\Attendance;
use App\Models\Role;
use App\Models\Student;
use App\Services\AttendanceService;
use App\Services\BiometricAttendanceService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AttendanceController extends Controller
{
    use ApiResponse;

    public function __construct(
        private readonly AttendanceService $attendanceService,
        private readonly BiometricAttendanceService $biometricService
    ) {}

    public function index(Request $request): JsonResponse
    {
        // Ensure midnight 12:00 AM reset has closed any open prior-day biometric check-ins
        $this->biometricService->resetExpiredSessions();

        $query = Attendance::query()->with([
            'user.student',
            'user.staff',
            'user.roles',
            'student.stream.schoolClass',
            'staff',
            'biometricData',
            'stream.schoolClass',
            'subject',
            'recorder',
        ]);

        $user = $request->user();
        if ($user->hasRole(Role::STUDENT) && ! $user->isAdmin()) {
            $studentId = $user->student?->id;
            $query->where(function ($q) use ($user, $studentId) {
                $q->where('user_id', $user->id);
                if ($studentId) {
                    $q->orWhere('student_id', $studentId);
                }
            });
        } elseif ($user->hasAnyRole([Role::TEACHER, Role::CLASS_TEACHER]) && ! $user->isAdmin()) {
            $streamIds = $user->teacherStreamIds();
            $staffId = $user->staff?->id;
            $query->where(function ($q) use ($user, $streamIds, $staffId) {
                $q->where('user_id', $user->id);
                if ($staffId) {
                    $q->orWhere('staff_id', $staffId);
                }
                if ($streamIds !== []) {
                    $q->orWhereIn('stream_id', $streamIds);
                }
            });
        }

        if ($date = $request->query('date')) {
            $query->whereDate('attendance_date', $date);
        }
        if ($dateFrom = $request->query('date_from')) {
            $query->whereDate('attendance_date', '>=', $dateFrom);
        }
        if ($dateTo = $request->query('date_to')) {
            $query->whereDate('attendance_date', '<=', $dateTo);
        }
        if ($classId = $request->query('class_id')) {
            $query->whereHas('stream', fn ($q) => $q->where('class_id', $classId));
        }
        if ($streamId = $request->query('stream_id')) {
            $query->where('stream_id', $streamId);
        }
        if ($userId = $request->query('user_id')) {
            $query->where('user_id', $userId);
        }
        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }
        if ($session = $request->query('session')) {
            $query->where('session', $session);
        }
        if ($source = $request->query('source')) {
            $query->where('source', $source);
        }
        if ($biometricState = $request->query('biometric_state')) {
            $query->where('biometric_state', $biometricState);
        }

        $perPage = min(max((int) $request->query('per_page', 25), 1), 100);
        $paginator = $query->orderByDesc('attendance_date')->orderByDesc('id')->paginate($perPage);

        return $this->paginatedResponse($paginator, AttendanceResource::class, 'Attendance records retrieved.');
    }

    public function store(RecordAttendanceRequest $request): JsonResponse
    {
        $saved = $this->attendanceService->record($request->user(), $request->validated());

        return $this->successResponse(
            AttendanceResource::collection($saved)->resolve(),
            'Attendance recorded successfully.',
            201
        );
    }

    public function update(Request $request, Attendance $attendance): JsonResponse
    {
        $user = $request->user();
        if ($user->hasAnyRole([Role::TEACHER, Role::CLASS_TEACHER]) && ! $user->isAdmin()) {
            $allowed = $user->teacherStreamIds();
            if ($attendance->stream_id && $allowed !== [] && ! in_array($attendance->stream_id, $allowed, true)) {
                return $this->errorResponse('You are not assigned to modify attendance for this stream.', 403);
            }
        }

        $validated = $request->validate([
            'status' => ['required', 'in:present,absent,late,excused'],
            'check_in_time' => ['nullable', 'string', 'max:10'],
            'check_out_time' => ['nullable', 'string', 'max:10'],
            'remarks' => ['nullable', 'string', 'max:255'],
        ]);

        $attendance->update([
            'status' => $validated['status'],
            'check_in_time' => array_key_exists('check_in_time', $validated) ? $validated['check_in_time'] : $attendance->check_in_time,
            'check_out_time' => array_key_exists('check_out_time', $validated) ? $validated['check_out_time'] : $attendance->check_out_time,
            'remarks' => array_key_exists('remarks', $validated) ? $validated['remarks'] : $attendance->remarks,
            'recorded_by' => $user->id,
        ]);

        return $this->successResponse(
            new AttendanceResource($attendance->fresh(['user.student', 'user.roles', 'stream.schoolClass', 'subject', 'recorder'])),
            'Attendance record updated.'
        );
    }

    public function studentHistory(Request $request, Student $student): JsonResponse
    {
        $this->authorize('view', $student);

        $records = Attendance::query()
            ->with(['user.student', 'user.roles', 'student.stream.schoolClass', 'staff', 'stream.schoolClass', 'subject', 'recorder', 'biometricData'])
            ->where(function ($q) use ($student) {
                $q->where('student_id', $student->id);
                if ($student->user_id) {
                    $q->orWhere('user_id', $student->user_id);
                }
            })
            ->orderByDesc('attendance_date')
            ->limit(100)
            ->get();

        $summary = $this->attendanceService->buildReport(
            [],
            $student->user_id ? [$student->user_id] : []
        )['summary'];

        return $this->successResponse([
            'student_id' => $student->id,
            'student_name' => $student->full_name,
            'summary' => $summary,
            'records' => AttendanceResource::collection($records)->resolve(),
        ], 'Student attendance history retrieved.');
    }

    public function report(Request $request): JsonResponse
    {
        $user = $request->user();
        $scopedUserIds = null;

        if ($user->hasRole(Role::STUDENT) && ! $user->isAdmin()) {
            $scopedUserIds = [$user->id];
        } elseif ($user->hasAnyRole([Role::TEACHER, Role::CLASS_TEACHER]) && ! $user->isAdmin()) {
            $streamIds = $user->teacherStreamIds();
            $scopedUserIds = $streamIds !== []
                ? Student::query()->whereIn('stream_id', $streamIds)->whereNotNull('user_id')->pluck('user_id')->map(fn ($id) => (int) $id)->all()
                : [$user->id];
        }

        $report = $this->attendanceService->buildReport([
            'class_id' => $request->query('class_id'),
            'stream_id' => $request->query('stream_id'),
            'user_id' => $request->query('user_id'),
            'date_from' => $request->query('date_from'),
            'date_to' => $request->query('date_to'),
        ], $scopedUserIds);

        return $this->successResponse($report, 'Attendance report generated.');
    }
}
