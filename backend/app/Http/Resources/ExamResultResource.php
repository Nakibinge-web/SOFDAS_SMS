<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ExamResultResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'examination_id' => $this->examination_id,
            'examination_name' => $this->whenLoaded('examination', fn () => $this->examination?->name),
            'student_id' => $this->student_id,
            'student_name' => $this->whenLoaded('student', fn () => $this->student?->full_name),
            'admission_number' => $this->whenLoaded('student', fn () => $this->student?->admission_number),
            'school_class_id' => $this->school_class_id,
            'class_name' => $this->whenLoaded('schoolClass', fn () => $this->schoolClass?->name),
            'subject_id' => $this->subject_id,
            'subject_name' => $this->whenLoaded('subject', fn () => $this->subject?->name),
            'subject_code' => $this->whenLoaded('subject', fn () => $this->subject?->code),
            'marks' => (string) $this->marks,
            'max_marks' => (string) $this->max_marks,
            'percentage' => (string) $this->percentage,
            'grade' => $this->grade,
            'points' => $this->points !== null ? (string) $this->points : null,
            'remark' => $this->remark,
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
