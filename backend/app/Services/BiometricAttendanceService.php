<?php

namespace App\Services;

use App\Http\Resources\AttendanceResource;
use App\Http\Resources\BiometricDataResource;
use App\Models\Attendance;
use App\Models\BiometricAttendanceLog;
use App\Models\BiometricData;
use App\Models\Staff;
use App\Models\Student;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class BiometricAttendanceService
{
    public function __construct(private readonly AuditService $audit) {}

    /**
     * Decode binary fingerprint template bytes from either an uploaded file or a base64 string.
     *
     * @return array{bytes: string, mime: string, size: int, hash: string}
     */
    public function extractTemplateBlob(?UploadedFile $file, ?string $base64Payload, ?string $declaredMime = null): array
    {
        $bytes = null;
        $mime = $declaredMime ?: 'application/octet-stream';

        if ($file !== null) {
            $raw = file_get_contents($file->getRealPath());
            if ($raw === false || strlen($raw) < 8) {
                throw ValidationException::withMessages([
                    'template_file' => ['The uploaded biometric template file is empty or too small.'],
                ]);
            }
            $bytes = $raw;
            $mime = $file->getMimeType() ?: ($file->getClientMimeType() ?: $mime);
        } elseif ($base64Payload !== null && trim($base64Payload) !== '') {
            $clean = trim($base64Payload);
            if (preg_match('/^data:([^;]+);base64,(.+)$/s', $clean, $matches) === 1) {
                $mime = $declaredMime ?: trim($matches[1]);
                $clean = $matches[2];
            }
            $decoded = base64_decode($clean, true);
            if ($decoded === false || strlen($decoded) < 8) {
                throw ValidationException::withMessages([
                    'template_base64' => ['Invalid base64 biometric template payload (must decode to at least 8 bytes).'],
                ]);
            }
            $bytes = $decoded;
        } else {
            throw ValidationException::withMessages([
                'template_base64' => ['Provide biometric template binary data via template_file or template_base64.'],
            ]);
        }

        $size = strlen($bytes);
        if ($size > 5 * 1024 * 1024) {
            throw ValidationException::withMessages([
                'template_file' => ['Biometric BLOB exceeds maximum allowed size of 5 MB.'],
            ]);
        }

        return [
            'bytes' => $bytes,
            'mime' => substr($mime, 0, 80),
            'size' => $size,
            'hash' => hash('sha256', $bytes),
        ];
    }

    /**
     * Enroll or update a student's or staff member's fingerprint template in biometric_data (BLOB storage).
     *
     * @param  array<string, mixed>  $data
     */
    public function enroll(array $data, ?UploadedFile $file, ?User $actor = null): BiometricData
    {
        $studentId = ! empty($data['student_id']) ? (int) $data['student_id'] : null;
        $staffId = ! empty($data['staff_id']) ? (int) $data['staff_id'] : null;

        if (($studentId === null && $staffId === null) || ($studentId !== null && $staffId !== null)) {
            throw ValidationException::withMessages([
                'person_type' => ['Specify exactly one target: either student_id OR staff_id.'],
            ]);
        }

        $personType = $studentId !== null ? BiometricData::PERSON_STUDENT : BiometricData::PERSON_STAFF;
        $fingerLabel = strtolower(trim((string) ($data['finger_label'] ?? 'right_thumb')));
        $replaceExisting = (bool) ($data['replace_existing'] ?? false);

        $blob = $this->extractTemplateBlob(
            $file,
            isset($data['template_base64']) ? (string) $data['template_base64'] : null,
            isset($data['template_mime']) ? (string) $data['template_mime'] : null
        );

        return DB::transaction(function () use (
            $studentId,
            $staffId,
            $personType,
            $fingerLabel,
            $replaceExisting,
            $blob,
            $data,
            $actor
        ): BiometricData {
            $existingSameFinger = BiometricData::query()
                ->when($studentId !== null, fn ($q) => $q->where('student_id', $studentId))
                ->when($staffId !== null, fn ($q) => $q->where('staff_id', $staffId))
                ->where('finger_label', $fingerLabel)
                ->first();

            if ($existingSameFinger && ! $replaceExisting) {
                throw ValidationException::withMessages([
                    'finger_label' => ["This finger ({$existingSameFinger->finger_display_name}) is already enrolled for this person. Enable overwrite to replace the stored BLOB."],
                ]);
            }

            $duplicateHash = BiometricData::query()
                ->where('template_hash', $blob['hash'])
                ->when($existingSameFinger, fn ($q) => $q->whereKeyNot($existingSameFinger->id))
                ->exists();

            if ($duplicateHash) {
                throw ValidationException::withMessages([
                    'template_base64' => ['This fingerprint BLOB is already registered to another biometric record.'],
                ]);
            }

            $deviceUserCode = ! empty($data['device_user_code']) ? strtoupper(trim((string) $data['device_user_code'])) : null;
            if ($deviceUserCode !== null) {
                $duplicateCode = BiometricData::query()
                    ->where('device_user_code', $deviceUserCode)
                    ->when($existingSameFinger, fn ($q) => $q->whereKeyNot($existingSameFinger->id))
                    ->exists();
                if ($duplicateCode) {
                    throw ValidationException::withMessages([
                        'device_user_code' => ["Device user code '{$deviceUserCode}' is already assigned."],
                    ]);
                }
            }

            $attributes = [
                'student_id' => $studentId,
                'staff_id' => $staffId,
                'person_type' => $personType,
                'finger_label' => $fingerLabel,
                'template_blob' => $blob['bytes'],
                'template_hash' => $blob['hash'],
                'template_mime' => $blob['mime'],
                'template_size' => $blob['size'],
                'device_id' => ! empty($data['device_id']) ? trim((string) $data['device_id']) : null,
                'device_user_code' => $deviceUserCode,
                'quality_score' => isset($data['quality_score']) ? (int) $data['quality_score'] : 95,
                'status' => $data['status'] ?? 'active',
                'enrolled_by' => $actor?->id,
                'enrolled_at' => now(),
                'notes' => ! empty($data['notes']) ? trim((string) $data['notes']) : null,
            ];

            if ($existingSameFinger) {
                $old = $existingSameFinger->toArray();
                $existingSameFinger->update($attributes);
                $record = $existingSameFinger->fresh(['student.stream.schoolClass', 'staff', 'enroller']);
                $this->audit->log('biometric.updated', $record, $old, $record->toArray());
            } else {
                $record = BiometricData::query()->create($attributes)
                    ->load(['student.stream.schoolClass', 'staff', 'enroller']);
                $this->audit->log('biometric.enrolled', $record, null, $record->toArray());
            }

            return $record;
        });
    }

    /**
     * Automatically resets any open "came_in" attendance sessions from dates strictly before the reference date (12:00 AM reset).
     * If a student or staff member scanned in at 7:00 AM and forgot to scan out before 12:00 AM,
     * this closes that day's open biometric state so their next-day 7:00 AM scan is cleanly recorded as "Came In".
     */
    public function resetExpiredSessions(?Carbon $referenceTime = null): int
    {
        $now = ($referenceTime ?? Carbon::now())->copy();
        $today = $now->toDateString();
        $midnightBoundary = $now->copy()->startOfDay();

        $openPreviousDays = Attendance::query()
            ->whereDate('attendance_date', '<', $today)
            ->where('biometric_state', Attendance::STATE_CAME_IN)
            ->whereNull('check_out_time')
            ->get();

        if ($openPreviousDays->isEmpty()) {
            return 0;
        }

        return DB::transaction(function () use ($openPreviousDays, $midnightBoundary): int {
            $count = 0;

            foreach ($openPreviousDays as $attendance) {
                $resetRemark = 'Auto-reset at 12:00 AM (missed check-out scan)';
                $newRemarks = $attendance->remarks
                    ? (str_contains($attendance->remarks, 'Auto-reset at 12:00 AM')
                        ? $attendance->remarks
                        : $attendance->remarks.' | '.$resetRemark)
                    : $resetRemark;

                $attendance->update([
                    'biometric_state' => Attendance::STATE_AUTO_RESET,
                    'auto_reset_at' => $midnightBoundary,
                    'remarks' => substr($newRemarks, 0, 255),
                ]);

                BiometricAttendanceLog::query()->create([
                    'biometric_data_id' => $attendance->biometric_data_id,
                    'attendance_id' => $attendance->id,
                    'student_id' => $attendance->student_id,
                    'staff_id' => $attendance->staff_id,
                    'person_type' => $attendance->student_id ? BiometricData::PERSON_STUDENT : BiometricData::PERSON_STAFF,
                    'event_type' => 'auto_reset',
                    'attendance_date' => $attendance->attendance_date?->toDateString() ?? $midnightBoundary->copy()->subDay()->toDateString(),
                    'scanned_at' => $midnightBoundary,
                    'device_id' => $attendance->device_id,
                    'message' => 'Session automatically reset at 12:00 AM after missed check-out scan.',
                ]);

                $count++;
            }

            return $count;
        });
    }

    /**
     * Process a fingerprint thumb scan from a biometric device or portal terminal:
     * - First scan of the calendar day -> Came In (check_in_time, biometric_state = came_in)
     * - Second scan before 12:00 AM -> Gone Out (check_out_time, biometric_state = gone_out)
     * - Resets automatically at 12:00 AM so next day's first scan is Came In even if previous check-out was missed.
     *
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    public function recordThumbScan(array $payload, ?UploadedFile $file = null, ?User $actor = null): array
    {
        $scannedAt = ! empty($payload['scanned_at'])
            ? Carbon::parse((string) $payload['scanned_at'])
            : Carbon::now();

        $today = $scannedAt->toDateString();
        $scanTime = $scannedAt->format('H:i:s');
        $prettyTime = $scannedAt->format('h:i A');
        $deviceId = ! empty($payload['device_id']) ? trim((string) $payload['device_id']) : null;

        // Guarantee midnight 12:00 AM reset has run for all prior days before evaluating today's scan
        $resetCount = $this->resetExpiredSessions($scannedAt);

        $biometric = $this->resolveBiometricRecord($payload, $file);

        if (! $biometric) {
            BiometricAttendanceLog::query()->create([
                'event_type' => 'unmatched',
                'attendance_date' => $today,
                'scanned_at' => $scannedAt,
                'device_id' => $deviceId,
                'message' => 'Unrecognized fingerprint template presented at scanner.',
            ]);

            throw ValidationException::withMessages([
                'fingerprint' => ['Fingerprint not recognized. Enroll this person in the Biometrics Record Portal first.'],
            ]);
        }

        if ($biometric->status !== 'active') {
            throw ValidationException::withMessages([
                'fingerprint' => ["This biometric profile is currently {$biometric->status} and cannot record attendance."],
            ]);
        }

        $biometric->load(['student.stream.schoolClass', 'staff.user', 'enroller']);

        $student = $biometric->student;
        $staff = $biometric->staff;

        if ($biometric->person_type === BiometricData::PERSON_STUDENT && (! $student || $student->status !== 'active')) {
            throw ValidationException::withMessages([
                'fingerprint' => ['The student linked to this fingerprint is inactive or missing.'],
            ]);
        }

        if ($biometric->person_type === BiometricData::PERSON_STAFF && (! $staff || $staff->status !== 'active')) {
            throw ValidationException::withMessages([
                'fingerprint' => ['The staff member linked to this fingerprint is inactive or missing.'],
            ]);
        }

        $linkedUserId = $student?->user_id ?? $staff?->user_id;
        $streamId = $student?->stream_id;
        $personName = $biometric->person_name;

        return DB::transaction(function () use (
            $biometric,
            $student,
            $staff,
            $linkedUserId,
            $streamId,
            $personName,
            $today,
            $scanTime,
            $prettyTime,
            $scannedAt,
            $deviceId,
            $actor,
            $resetCount
        ): array {
            // Find existing full_day attendance record for TODAY (00:00:00 to 23:59:59)
            $existing = Attendance::query()
                ->whereDate('attendance_date', $today)
                ->where('session', 'full_day')
                ->where(function ($q) use ($student, $staff, $linkedUserId) {
                    if ($student) {
                        $q->where('student_id', $student->id);
                    } elseif ($staff) {
                        $q->where('staff_id', $staff->id);
                    }
                    if ($linkedUserId) {
                        $q->orWhere('user_id', $linkedUserId);
                    }
                })
                ->first();

            // CASE 1: No check-in yet today -> CAME IN
            if (! $existing || $existing->check_in_time === null) {
                $remark = "Came in via fingerprint ({$biometric->finger_display_name}) at {$prettyTime}";

                if ($existing) {
                    $existing->update([
                        'student_id' => $student?->id ?? $existing->student_id,
                        'staff_id' => $staff?->id ?? $existing->staff_id,
                        'biometric_data_id' => $biometric->id,
                        'stream_id' => $streamId ?? $existing->stream_id,
                        'source' => Attendance::SOURCE_BIOMETRIC,
                        'check_in_time' => $scanTime,
                        'check_out_time' => null,
                        'status' => 'present',
                        'biometric_state' => Attendance::STATE_CAME_IN,
                        'device_id' => $deviceId ?? $biometric->device_id,
                        'remarks' => $remark,
                        'recorded_by' => $actor?->id ?? $existing->recorded_by,
                    ]);
                    $attendance = $existing;
                } else {
                    $attendance = Attendance::query()->create([
                        'user_id' => $linkedUserId,
                        'student_id' => $student?->id,
                        'staff_id' => $staff?->id,
                        'biometric_data_id' => $biometric->id,
                        'stream_id' => $streamId,
                        'attendance_date' => $today,
                        'session' => 'full_day',
                        'source' => Attendance::SOURCE_BIOMETRIC,
                        'check_in_time' => $scanTime,
                        'check_out_time' => null,
                        'status' => 'present',
                        'biometric_state' => Attendance::STATE_CAME_IN,
                        'device_id' => $deviceId ?? $biometric->device_id,
                        'remarks' => $remark,
                        'recorded_by' => $actor?->id,
                    ]);
                }

                $biometric->update(['last_matched_at' => $scannedAt]);

                BiometricAttendanceLog::query()->create([
                    'biometric_data_id' => $biometric->id,
                    'attendance_id' => $attendance->id,
                    'student_id' => $student?->id,
                    'staff_id' => $staff?->id,
                    'person_type' => $biometric->person_type,
                    'event_type' => 'came_in',
                    'attendance_date' => $today,
                    'scanned_at' => $scannedAt,
                    'device_id' => $deviceId ?? $biometric->device_id,
                    'message' => "{$personName} came in at {$prettyTime}.",
                ]);

                $attendance->load(['user.roles', 'student.stream.schoolClass', 'staff', 'stream.schoolClass', 'subject', 'recorder', 'biometricData']);

                return [
                    'http_status' => 201,
                    'action' => 'came_in',
                    'action_label' => 'Came In',
                    'message' => "{$personName} recorded as Came In at {$prettyTime}.",
                    'attendance_date' => $today,
                    'scanned_at' => $scannedAt->toISOString(),
                    'resets_at' => $scannedAt->copy()->addDay()->startOfDay()->toISOString(),
                    'reset_previous_day_count' => $resetCount,
                    'biometric' => (new BiometricDataResource($biometric))->resolve(),
                    'attendance' => (new AttendanceResource($attendance))->resolve(),
                ];
            }

            // CASE 2: Already came in today AND not yet gone out (before 12:00 AM) -> GONE OUT
            if ($existing->check_out_time === null) {
                $inPretty = Carbon::parse($today.' '.$existing->check_in_time)->format('h:i A');
                $remark = "Came in at {$inPretty}; Gone out via fingerprint ({$biometric->finger_display_name}) at {$prettyTime}";

                $existing->update([
                    'student_id' => $student?->id ?? $existing->student_id,
                    'staff_id' => $staff?->id ?? $existing->staff_id,
                    'biometric_data_id' => $biometric->id,
                    'source' => Attendance::SOURCE_BIOMETRIC,
                    'check_out_time' => $scanTime,
                    'biometric_state' => Attendance::STATE_GONE_OUT,
                    'device_id' => $deviceId ?? $existing->device_id ?? $biometric->device_id,
                    'remarks' => substr($remark, 0, 255),
                    'recorded_by' => $actor?->id ?? $existing->recorded_by,
                ]);

                $biometric->update(['last_matched_at' => $scannedAt]);

                BiometricAttendanceLog::query()->create([
                    'biometric_data_id' => $biometric->id,
                    'attendance_id' => $existing->id,
                    'student_id' => $student?->id,
                    'staff_id' => $staff?->id,
                    'person_type' => $biometric->person_type,
                    'event_type' => 'gone_out',
                    'attendance_date' => $today,
                    'scanned_at' => $scannedAt,
                    'device_id' => $deviceId ?? $biometric->device_id,
                    'message' => "{$personName} went out at {$prettyTime}.",
                ]);

                $existing->load(['user.roles', 'student.stream.schoolClass', 'staff', 'stream.schoolClass', 'subject', 'recorder', 'biometricData']);

                return [
                    'http_status' => 200,
                    'action' => 'gone_out',
                    'action_label' => 'Gone Out',
                    'message' => "{$personName} recorded as Gone Out at {$prettyTime}.",
                    'attendance_date' => $today,
                    'scanned_at' => $scannedAt->toISOString(),
                    'resets_at' => $scannedAt->copy()->addDay()->startOfDay()->toISOString(),
                    'reset_previous_day_count' => $resetCount,
                    'biometric' => (new BiometricDataResource($biometric))->resolve(),
                    'attendance' => (new AttendanceResource($existing))->resolve(),
                ];
            }

            // CASE 3: Already came in AND gone out today before 12:00 AM
            $inPretty = Carbon::parse($today.' '.$existing->check_in_time)->format('h:i A');
            $outPretty = Carbon::parse($today.' '.$existing->check_out_time)->format('h:i A');

            BiometricAttendanceLog::query()->create([
                'biometric_data_id' => $biometric->id,
                'attendance_id' => $existing->id,
                'student_id' => $student?->id,
                'staff_id' => $staff?->id,
                'person_type' => $biometric->person_type,
                'event_type' => 'already_gone_out',
                'attendance_date' => $today,
                'scanned_at' => $scannedAt,
                'device_id' => $deviceId ?? $biometric->device_id,
                'message' => "{$personName} already completed check-in ({$inPretty}) and check-out ({$outPretty}) for {$today}.",
            ]);

            throw ValidationException::withMessages([
                'fingerprint' => ["{$personName} already came in at {$inPretty} and went out at {$outPretty} today. Attendance resets automatically at 12:00 AM."],
            ]);
        });
    }

    /**
     * Resolve a biometric_data record by binary BLOB match, device_user_code, or biometric_data_id.
     *
     * @param  array<string, mixed>  $payload
     */
    private function resolveBiometricRecord(array $payload, ?UploadedFile $file = null): ?BiometricData
    {
        if ($file !== null || ! empty($payload['template_base64'])) {
            $blob = $this->extractTemplateBlob(
                $file,
                isset($payload['template_base64']) ? (string) $payload['template_base64'] : null
            );

            $candidate = BiometricData::query()->where('template_hash', $blob['hash'])->first();
            if (! $candidate) {
                return null;
            }

            // Verify raw BLOB binary equality against stored template_blob
            $storedBytes = is_resource($candidate->template_blob)
                ? stream_get_contents($candidate->template_blob)
                : (string) $candidate->template_blob;

            return hash_equals($storedBytes, $blob['bytes']) ? $candidate : null;
        }

        if (! empty($payload['device_user_code'])) {
            return BiometricData::query()
                ->where('device_user_code', strtoupper(trim((string) $payload['device_user_code'])))
                ->first();
        }

        if (! empty($payload['biometric_data_id'])) {
            return BiometricData::query()->find((int) $payload['biometric_data_id']);
        }

        return null;
    }

    /**
     * Build live biometric dashboard & portal summary.
     *
     * @return array<string, mixed>
     */
    public function summary(?Carbon $referenceTime = null): array
    {
        $now = ($referenceTime ?? Carbon::now())->copy();
        $today = $now->toDateString();
        $this->resetExpiredSessions($now);

        $allBiometrics = BiometricData::query()->with('staff:id,staff_category')->get();
        $activeBiometrics = $allBiometrics->where('status', 'active');

        $studentsEnrolled = $activeBiometrics->where('person_type', BiometricData::PERSON_STUDENT)->pluck('student_id')->unique()->count();
        $teachingEnrolled = $activeBiometrics
            ->where('person_type', BiometricData::PERSON_STAFF)
            ->filter(fn (BiometricData $b) => $b->staff?->staff_category === Staff::CATEGORY_TEACHING)
            ->pluck('staff_id')
            ->unique()
            ->count();
        $nonTeachingEnrolled = $activeBiometrics
            ->where('person_type', BiometricData::PERSON_STAFF)
            ->filter(fn (BiometricData $b) => $b->staff?->staff_category === Staff::CATEGORY_NON_TEACHING)
            ->pluck('staff_id')
            ->unique()
            ->count();

        $todayBiometric = Attendance::query()
            ->whereDate('attendance_date', $today)
            ->where('source', Attendance::SOURCE_BIOMETRIC)
            ->get();

        $autoResetCount = Attendance::query()
            ->where('biometric_state', Attendance::STATE_AUTO_RESET)
            ->whereDate('auto_reset_at', $today)
            ->count();

        return [
            'today' => $today,
            'next_reset_at' => $now->copy()->addDay()->startOfDay()->toISOString(),
            'total_templates' => $allBiometrics->count(),
            'active_templates' => $activeBiometrics->count(),
            'students_enrolled' => $studentsEnrolled,
            'teaching_staff_enrolled' => $teachingEnrolled,
            'non_teaching_staff_enrolled' => $nonTeachingEnrolled,
            'total_blob_bytes' => (int) $allBiometrics->sum('template_size'),
            'today_came_in' => $todayBiometric->where('biometric_state', Attendance::STATE_CAME_IN)->count(),
            'today_gone_out' => $todayBiometric->where('biometric_state', Attendance::STATE_GONE_OUT)->count(),
            'today_total_scanned' => $todayBiometric->count(),
            'auto_reset_last_midnight' => $autoResetCount,
        ];
    }

    /**
     * Build live gate presence board for today + recent biometric scan logs.
     *
     * @return array<string, mixed>
     */
    public function liveBoard(?string $date = null): array
    {
        $now = Carbon::now();
        $this->resetExpiredSessions($now);

        $targetDate = $date ?: $now->toDateString();

        $todayEntries = Attendance::query()
            ->with(['user.roles', 'student.stream.schoolClass', 'staff', 'stream.schoolClass', 'biometricData', 'recorder'])
            ->whereDate('attendance_date', $targetDate)
            ->where('source', Attendance::SOURCE_BIOMETRIC)
            ->orderByDesc('updated_at')
            ->get();

        $recentLogs = BiometricAttendanceLog::query()
            ->with(['student', 'staff', 'biometricData'])
            ->orderByDesc('scanned_at')
            ->orderByDesc('id')
            ->limit(25)
            ->get()
            ->map(function (BiometricAttendanceLog $log) {
                $personName = $log->student?->full_name ?? $log->staff?->full_name ?? 'Unknown';
                $identifier = $log->student?->admission_number ?? $log->staff?->staff_number;
                $category = $log->student_id
                    ? 'student'
                    : ($log->staff?->staff_category === Staff::CATEGORY_TEACHING ? 'teaching_staff' : ($log->staff_id ? 'non_teaching_staff' : null));

                return [
                    'id' => $log->id,
                    'event_type' => $log->event_type,
                    'person_name' => $personName,
                    'person_identifier' => $identifier,
                    'person_category' => $category,
                    'finger_label' => $log->biometricData?->finger_display_name,
                    'attendance_date' => $log->attendance_date?->toDateString(),
                    'scanned_at' => $log->scanned_at?->toISOString(),
                    'device_id' => $log->device_id,
                    'message' => $log->message,
                ];
            })
            ->values()
            ->all();

        return [
            'date' => $targetDate,
            'server_time' => $now->toISOString(),
            'next_reset_at' => $now->copy()->addDay()->startOfDay()->toISOString(),
            'counts' => [
                'came_in' => $todayEntries->where('biometric_state', Attendance::STATE_CAME_IN)->count(),
                'gone_out' => $todayEntries->where('biometric_state', Attendance::STATE_GONE_OUT)->count(),
                'auto_reset' => $todayEntries->where('biometric_state', Attendance::STATE_AUTO_RESET)->count(),
                'total' => $todayEntries->count(),
            ],
            'entries' => AttendanceResource::collection($todayEntries)->resolve(),
            'recent_logs' => $recentLogs,
        ];
    }
}
