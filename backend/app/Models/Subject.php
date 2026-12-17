<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Subject extends Model
{
    protected $fillable = [
        'name',
        'code',
        'department',
        'description',
        'is_compulsory',
        'pass_mark',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'is_compulsory' => 'boolean',
            'pass_mark' => 'decimal:2',
        ];
    }

    public function students(): BelongsToMany
    {
        return $this->belongsToMany(Student::class, 'student_subject')
            ->withPivot(['academic_year', 'term', 'enrolled_at', 'status'])
            ->withTimestamps();
    }

    public function teachers(): BelongsToMany
    {
        return $this->belongsToMany(Teacher::class, 'teacher_subject')
            ->withPivot(['is_primary', 'assigned_at', 'status'])
            ->withTimestamps();
    }
}
