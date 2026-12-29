<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'phone' => $this->phone,
            'status' => $this->status,
            'avatar_url' => $this->avatar_url,
            'last_login_at' => $this->last_login_at?->toISOString(),
            'roles' => $this->whenLoaded('roles', fn () => $this->roles->map(fn ($r) => [
                'id' => $r->id,
                'name' => $r->name,
                'display_name' => $r->display_name,
            ])->values()->all(), fn () => $this->roleNames()),
            'permissions' => $this->permissionNames(),
            'staff_id' => $this->whenLoaded('staff', fn () => $this->staff?->id),
            'teacher_id' => $this->whenLoaded('teacher', fn () => $this->teacher?->id),
            'student_id' => $this->whenLoaded('student', fn () => $this->student?->id),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
