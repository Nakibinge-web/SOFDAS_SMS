<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class GuardianResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'first_name' => $this->first_name,
            'last_name' => $this->last_name,
            'full_name' => $this->full_name,
            'phone' => $this->phone,
            'email' => $this->email,
            'occupation' => $this->occupation,
            'address' => $this->address,
            'students' => $this->whenLoaded('students', fn () => $this->students->map(fn ($s) => [
                'id' => $s->id,
                'admission_number' => $s->admission_number,
                'full_name' => $s->full_name,
                'class_name' => $s->currentClass?->name,
                'relationship' => $s->pivot?->relationship,
                'is_primary' => (bool) ($s->pivot?->is_primary ?? false),
            ])->values()->all()),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
