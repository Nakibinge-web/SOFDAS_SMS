<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BiometricDataResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $student = $this->whenLoaded('student') ? $this->student : null;
        $staff = $this->whenLoaded('staff') ? $this->staff : null;

        return [
            'id' => $this->id,
            'person_type' => $this->person_type,
            'person_category' => $this->person_category,
            'person_category_label' => match ($this->person_category) {
                'student' => 'Student',
                'teaching_staff' => 'Teaching Staff',
                'non_teaching_staff' => 'Non-Teaching Staff',
                default => 'Staff',
            },
            'student_id' => $this->student_id,
            'staff_id' => $this->staff_id,
            'person_name' => $this->person_name,
            'person_identifier' => $this->person_identifier,
            'class_name' => $student?->stream?->schoolClass?->name,
            'stream_name' => $student?->stream?->name,
            'department' => $staff?->department,
            'designation' => $staff?->designation,
            'staff_category' => $staff?->staff_category,
            'finger_label' => $this->finger_label,
            'finger_display_name' => $this->finger_display_name,
            'template_hash' => $this->template_hash,
            'template_hash_short' => substr((string) $this->template_hash, 0, 12),
            'template_mime' => $this->template_mime,
            'template_size' => (int) $this->template_size,
            'has_blob' => ((int) $this->template_size) > 0,
            'device_id' => $this->device_id,
            'device_user_code' => $this->device_user_code,
            'quality_score' => $this->quality_score,
            'status' => $this->status,
            'enrolled_by' => $this->enrolled_by,
            'enrolled_by_name' => $this->whenLoaded('enroller', fn () => $this->enroller?->name),
            'enrolled_at' => $this->enrolled_at?->toISOString(),
            'last_matched_at' => $this->last_matched_at?->toISOString(),
            'notes' => $this->notes,
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
