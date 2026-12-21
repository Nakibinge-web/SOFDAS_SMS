<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StudentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $stream = $this->relationLoaded('stream') ? $this->stream : null;
        $schoolClass = ($stream && $stream->relationLoaded('schoolClass')) ? $stream->schoolClass : null;
        $academicYear = $this->relationLoaded('academicYear') ? $this->academicYear : null;

        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'admission_number' => $this->admission_number,
            'first_name' => $this->first_name,
            'middle_name' => $this->middle_name,
            'last_name' => $this->last_name,
            'full_name' => $this->full_name,
            'gender' => $this->gender,
            'date_of_birth' => $this->date_of_birth?->toDateString(),
            'nationality' => $this->nationality,
            'email' => $this->email,
            'phone' => $this->phone,
            'address' => $this->address,
            'photo_url' => $this->photo_url,
            'stream_id' => $this->stream_id,
            'academic_year_id' => $this->academic_year_id,
            'academic_year' => $academicYear ? [
                'id' => $academicYear->id,
                'name' => $academicYear->name,
                'is_current' => (bool) $academicYear->is_current,
            ] : null,
            'class_id' => $schoolClass?->id ?? $stream?->class_id,
            'stream' => $stream ? [
                'id' => $stream->id,
                'class_id' => $stream->class_id,
                'name' => $stream->name,
                'code' => $stream->code,
            ] : null,
            'school_class' => $schoolClass ? [
                'id' => $schoolClass->id,
                'name' => $schoolClass->name,
                'code' => $schoolClass->code,
            ] : null,
            'guardian_name' => $this->guardian_name,
            'guardian_phone' => $this->guardian_phone,
            'guardian_email' => $this->guardian_email,
            'guardian_relationship' => $this->guardian_relationship,
            'medical_notes' => $this->medical_notes,
            'subjects' => $this->whenLoaded('subjects', fn () => $this->subjects->map(fn ($sub) => [
                'id' => $sub->id,
                'name' => $sub->name,
                'code' => $sub->code,
                'department' => $sub->department,
            ])->values()->all()),
            'enrollment_date' => $this->enrollment_date?->toDateString(),
            'status' => $this->status,
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
