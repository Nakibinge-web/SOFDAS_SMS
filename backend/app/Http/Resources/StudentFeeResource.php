<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StudentFeeResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'student_id' => $this->student_id,
            'student_name' => $this->whenLoaded('student', fn () => $this->student?->full_name),
            'admission_number' => $this->whenLoaded('student', fn () => $this->student?->admission_number),
            'class_name' => $this->whenLoaded('student', fn () => $this->student?->currentClass?->name),
            'fee_structure_id' => $this->fee_structure_id,
            'academic_year_id' => $this->academic_year_id,
            'academic_term_id' => $this->academic_term_id,
            'academic_year' => $this->whenLoaded('academicYear', fn () => $this->academicYear?->name),
            'academic_term' => $this->whenLoaded('academicTerm', fn () => $this->academicTerm?->name),
            'description' => $this->description,
            'amount_due' => (string) $this->amount_due,
            'discount' => (string) $this->discount,
            'amount_paid' => (string) $this->amount_paid,
            'balance' => (string) $this->balance,
            'due_date' => $this->due_date?->toDateString(),
            'status' => $this->status,
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
