<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AttendanceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'user_name' => $this->whenLoaded('user', fn () => $this->user?->name),
            'user_email' => $this->whenLoaded('user', fn () => $this->user?->email),
            'user_roles' => $this->whenLoaded('user', fn () => $this->user?->roles?->pluck('display_name')->values()->all() ?? []),
            'admission_number' => $this->whenLoaded('user', fn () => $this->user?->student?->admission_number),
            'stream_id' => $this->stream_id,
            'stream_name' => $this->whenLoaded('stream', fn () => $this->stream?->name),
            'class_id' => $this->whenLoaded('stream', fn () => $this->stream?->class_id),
            'class_name' => $this->whenLoaded('stream', fn () => $this->stream?->schoolClass?->name),
            'subject_id' => $this->subject_id,
            'subject_name' => $this->whenLoaded('subject', fn () => $this->subject?->name),
            'attendance_date' => $this->attendance_date?->toDateString(),
            'session' => $this->session,
            'check_in_time' => $this->check_in_time,
            'check_out_time' => $this->check_out_time,
            'status' => $this->status,
            'remarks' => $this->remarks,
            'recorded_by' => $this->recorded_by,
            'recorded_by_name' => $this->whenLoaded('recorder', fn () => $this->recorder?->name),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
