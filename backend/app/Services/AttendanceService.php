<?php

namespace App\Services;

use App\Models\Attendance;
use App\Models\Role;
use App\Models\Student;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AttendanceService
{
    /**
     * Records attendance for one or more users (students or staff/teachers).
     * Prevents duplicate records for the same user + date + session unless allow_update is true.
     *
     * @return Collection<int, Attendance>
     */
    public function record(User $actor, array $payload): Collection
    {
        $streamId = ! empty($payload['stream_id']) ? (int) $payload['stream_id'] : null;
        $subjectId = ! empty($payload['subject_id']) ? (int) $payload['subject_id'] : null;
        $date = $payload['attendance_date'];
        $session = $payload['session'] ?? 'full_day';
        $allowUpdate = (bool) ($payload['allow_update'] ?? false);

        if ($streamId && $actor->hasAnyRole([Role::TEACHER, Role::CLASS_TEACHER]) && ! $actor->isAdmin()) {
            $allowedStreams = $actor->teacherStreamIds();
            if ($allowedStreams !== [] && ! in_array($streamId, $allowedStreams, true)) {
                throw new AuthorizationException('You are not assigned to record attendance for this stream.');
            }
        }

        $records = $payload['records'] ?? [[
            'user_id' => $payload['user_id'] ?? null,
            'student_id' => $payload['student_id'] ?? null,
            'status' => $payload['status'],
            'check_in_time' => $payload['check_in_time'] ?? null,
            'check_out_time' => $payload['check_out_time'] ?? null,
            'remarks' => $payload['remarks'] ?? null,
        ]];

        return DB::transaction(function () use (
            $records,
            $streamId,
            $subjectId,
            $date,
            $session,
            $allowUpdate,
            $actor
        ): Collection {
            $saved = collect();

            foreach ($records as $item) {
                $userId = ! empty($item['user_id']) ? (int) $item['user_id'] : null;
                $itemStreamId = ! empty($item['stream_id']) ? (int) $item['stream_id'] : $streamId;

                if (! $userId && ! empty($item['student_id'])) {
                    $student = Student::query()->find((int) $item['student_id']);
                    $userId = $student?->user_id;
                    $itemStreamId = $itemStreamId ?? $student?->stream_id;
                }

                if (! $userId) {
                    throw ValidationException::withMessages([
                        'records' => ['Each attendance entry requires a linked user account.'],
                    ]);
                }

                $existing = Attendance::query()
                    ->where('user_id', $userId)
                    ->whereDate('attendance_date', $date)
                    ->where('session', $session)
                    ->first();

                if ($existing && ! $allowUpdate) {
                    $targetUser = User::query()->find($userId);
                    $label = $targetUser ? "{$targetUser->name} ({$targetUser->email})" : "User #{$userId}";

                    throw ValidationException::withMessages([
                        'records' => ["Attendance already recorded for {$label} on {$date} ({$session}). Enable overwrite to update."],
                    ]);
                }

                $attributes = [
                    'stream_id' => $itemStreamId,
                    'subject_id' => $subjectId,
                    'check_in_time' => $item['check_in_time'] ?? null,
                    'check_out_time' => $item['check_out_time'] ?? null,
                    'status' => $item['status'],
                    'remarks' => $item['remarks'] ?? null,
                    'recorded_by' => $actor->id,
                ];

                if ($existing) {
                    $existing->update($attributes);
                    $attendance = $existing->fresh(['user.student', 'user.roles', 'stream.schoolClass', 'subject', 'recorder']);
                } else {
                    $attendance = Attendance::query()->create(array_merge([
                        'user_id' => $userId,
                        'attendance_date' => $date,
                        'session' => $session,
                    ], $attributes))->load(['user.student', 'user.roles', 'stream.schoolClass', 'subject', 'recorder']);
                }

                $saved->push($attendance);
            }

            return $saved;
        });
    }

    /**
     * @param  array<string, mixed>  $filters
     * @param  array<int>|null  $scopedUserIds
     */
    public function buildReport(array $filters, ?array $scopedUserIds = null): array
    {
        $query = Attendance::query();

        if ($scopedUserIds !== null) {
            if ($scopedUserIds === []) {
                return [
                    'summary' => [
                        'total' => 0,
                        'present' => 0,
                        'absent' => 0,
                        'late' => 0,
                        'excused' => 0,
                        'attendance_rate' => 0.0,
                    ],
                    'by_class' => [],
                ];
            }
            $query->whereIn('attendance.user_id', $scopedUserIds);
        }

        if (! empty($filters['stream_id'])) {
            $query->where('attendance.stream_id', $filters['stream_id']);
        }
        if (! empty($filters['class_id'])) {
            $classId = (int) $filters['class_id'];
            $query->whereHas('stream', fn ($q) => $q->where('class_id', $classId));
        }
        if (! empty($filters['user_id'])) {
            $query->where('attendance.user_id', $filters['user_id']);
        }
        if (! empty($filters['date_from'])) {
            $query->whereDate('attendance.attendance_date', '>=', $filters['date_from']);
        }
        if (! empty($filters['date_to'])) {
            $query->whereDate('attendance.attendance_date', '<=', $filters['date_to']);
        }

        $counts = (clone $query)
            ->selectRaw('attendance.status, COUNT(*) as total')
            ->groupBy('attendance.status')
            ->pluck('total', 'status')
            ->all();

        $present = (int) ($counts['present'] ?? 0);
        $absent = (int) ($counts['absent'] ?? 0);
        $late = (int) ($counts['late'] ?? 0);
        $excused = (int) ($counts['excused'] ?? 0);
        $total = $present + $absent + $late + $excused;
        $attendanceRate = $total > 0 ? round((($present + $late) / $total) * 100, 2) : 0.0;

        $byClass = (clone $query)
            ->join('streams', 'streams.id', '=', 'attendance.stream_id')
            ->join('classes', 'classes.id', '=', 'streams.class_id')
            ->selectRaw("classes.id as class_id, classes.name as class_name, COUNT(*) as total, SUM(CASE WHEN attendance.status = 'present' THEN 1 ELSE 0 END) as present, SUM(CASE WHEN attendance.status = 'absent' THEN 1 ELSE 0 END) as absent, SUM(CASE WHEN attendance.status = 'late' THEN 1 ELSE 0 END) as late, SUM(CASE WHEN attendance.status = 'excused' THEN 1 ELSE 0 END) as excused")
            ->groupBy('classes.id', 'classes.name')
            ->get()
            ->map(fn ($row) => [
                'class_id' => (int) $row->class_id,
                'class_name' => $row->class_name,
                'total' => (int) $row->total,
                'present' => (int) $row->present,
                'absent' => (int) $row->absent,
                'late' => (int) $row->late,
                'excused' => (int) $row->excused,
                'rate' => (int) $row->total > 0 ? round((((int) $row->present + (int) $row->late) / (int) $row->total) * 100, 2) : 0.0,
            ])
            ->values()
            ->all();

        return [
            'summary' => [
                'total' => $total,
                'present' => $present,
                'absent' => $absent,
                'late' => $late,
                'excused' => $excused,
                'attendance_rate' => $attendanceRate,
            ],
            'by_class' => $byClass,
        ];
    }
}
