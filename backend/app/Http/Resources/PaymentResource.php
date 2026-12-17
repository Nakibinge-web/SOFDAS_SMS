<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PaymentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'receipt_number' => $this->receipt_number,
            'student_id' => $this->student_id,
            'student_name' => $this->whenLoaded('student', fn () => $this->student?->full_name),
            'admission_number' => $this->whenLoaded('student', fn () => $this->student?->admission_number),
            'class_name' => $this->whenLoaded('student', fn () => $this->student?->currentClass?->name),
            'student_fee_id' => $this->student_fee_id,
            'fee_description' => $this->whenLoaded('studentFee', fn () => $this->studentFee?->description),
            'remaining_balance' => $this->whenLoaded('studentFee', fn () => (string) $this->studentFee?->balance),
            'amount' => (string) $this->amount,
            'payment_method' => $this->payment_method,
            'reference_number' => $this->reference_number,
            'payment_date' => $this->payment_date?->toDateString(),
            'notes' => $this->notes,
            'received_by' => $this->whenLoaded('receiver', fn () => $this->receiver?->name),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
