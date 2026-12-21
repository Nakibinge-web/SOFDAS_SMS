<?php

namespace App\Http\Resources;

use App\Models\Stream;
use App\Models\Subject;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StaffResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $teacher = $this->relationLoaded('user') && $this->user?->relationLoaded('teacher')
            ? $this->user->teacher
            : null;

        return [
            'id' => $this->id,
            'user_id' => $this->user_id,
            'teacher_id' => $teacher?->id,
            'employee_number' => $teacher?->employee_number,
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
            'specialization' => $teacher?->specialization,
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
            'subjects' => $teacher && $teacher->relationLoaded('subjects')
                ? $teacher->subjects->map(fn (Subject $s) => [
                    'id' => $s->id,
                    'name' => $s->name,
                    'code' => $s->code,
                    'is_primary' => (bool) ($s->pivot?->is_primary ?? false),
                ])->values()->all()
                : [],
            'streams' => $teacher && $teacher->relationLoaded('streams')
                ? $teacher->streams->map(fn (Stream $st) => [
                    'id' => $st->id,
                    'name' => $st->name,
                    'class_id' => $st->class_id,
                    'class_name' => $st->schoolClass?->name,
                    'is_class_teacher' => (bool) ($st->pivot?->is_class_teacher ?? false),
                ])->values()->all()
                : [],
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
