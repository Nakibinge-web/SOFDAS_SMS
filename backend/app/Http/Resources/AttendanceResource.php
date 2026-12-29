<?php

namespace App\Http\Resources;

use App\Models\Attendance;
use App\Models\Staff;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AttendanceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $student = $this->relationLoaded('student') ? $this->student : ($this->relationLoaded('user') ? $this->user?->student : null);
        $staff = $this->relationLoaded('staff') ? $this->staff : ($this->relationLoaded('user') ? $this->user?->staff : null);

        $personName = $student?->full_name
            ?? $staff?->full_name
            ?? ($this->relationLoaded('user') ? $this->user?->name : null);

        $personCategory = 'user';
        if ($student) {
            $personCategory = 'student';
        } elseif ($staff) {
            $personCategory = $staff->staff_category === Staff::CATEGORY_TEACHING ? 'teaching_staff' : 'non_teaching_staff';
        }

        $biometricStateLabel = match ($this->biometric_state) {
            Attendance::STATE_CAME_IN => 'Came In',
            Attendance::STATE_GONE_OUT => 'Gone Out',
            Attendance::STATE_AUTO_RESET => 'Auto-Reset (12:00 AM)',
            default => null,
        };

        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'student_id' => $this->student_id ?? $student?->id,
            'staff_id' => $this->staff_id ?? $staff?->id,
            'biometric_data_id' => $this->biometric_data_id,
            'user_name' => $personName,
            'person_name' => $personName,
            'person_category' => $personCategory,
            'person_identifier' => $student?->admission_number ?? $staff?->staff_number,
            'user_email' => $this->whenLoaded('user', fn () => $this->user?->email),
            'user_roles' => $this->whenLoaded('user', fn () => $this->user?->roles?->pluck('display_name')->values()->all() ?? []),
            'admission_number' => $student?->admission_number,
            'staff_number' => $staff?->staff_number,
            'stream_id' => $this->stream_id,
            'stream_name' => $this->whenLoaded('stream', fn () => $this->stream?->name),
            'class_id' => $this->whenLoaded('stream', fn () => $this->stream?->class_id),
            'class_name' => $this->whenLoaded('stream', fn () => $this->stream?->schoolClass?->name),
            'subject_id' => $this->subject_id,
            'subject_name' => $this->whenLoaded('subject', fn () => $this->subject?->name),
            'attendance_date' => $this->attendance_date?->toDateString(),
            'session' => $this->session,
            'source' => $this->source ?? Attendance::SOURCE_MANUAL,
            'check_in_time' => $this->check_in_time,
            'check_out_time' => $this->check_out_time,
            'status' => $this->status,
            'biometric_state' => $this->biometric_state,
            'biometric_state_label' => $biometricStateLabel,
            'device_id' => $this->device_id,
            'auto_reset_at' => $this->auto_reset_at?->toISOString(),
            'remarks' => $this->remarks,
            'recorded_by' => $this->recorded_by,
            'recorded_by_name' => $this->whenLoaded('recorder', fn () => $this->recorder?->name),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
