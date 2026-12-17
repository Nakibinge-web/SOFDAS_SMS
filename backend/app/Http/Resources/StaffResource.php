<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StaffResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'staff_number' => $this->staff_number,
            'staff_category' => $this->staff_category,
            'first_name' => $this->first_name,
            'last_name' => $this->last_name,
            'full_name' => $this->full_name,
            'email' => $this->whenLoaded('user', fn () => $this->user?->email),
            'gender' => $this->gender,
            'date_of_birth' => $this->date_of_birth?->toDateString(),
            'phone' => $this->phone,
            'address' => $this->address,
            'department' => $this->department,
            'designation' => $this->designation,
            'qualification' => $this->qualification,
            'employment_type' => $this->employment_type,
            'hire_date' => $this->hire_date?->toDateString(),
            'salary' => $this->salary !== null ? (string) $this->salary : null,
            'status' => $this->status,
            'roles' => $this->whenLoaded('user', fn () => $this->user?->roles->map(fn ($r) => [
                'id' => $r->id,
                'name' => $r->name,
                'display_name' => $r->display_name,
            ])->values()->all() ?? []),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
