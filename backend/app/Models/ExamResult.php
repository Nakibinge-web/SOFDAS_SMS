<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ExamResult extends Model
{
    protected $fillable = [
        'examination_id',
        'student_id',
        'school_class_id',
        'subject_id',
        'marks',
        'max_marks',
        'percentage',
        'grade',
        'points',
        'remark',
        'recorded_by',
    ];

    protected function casts(): array
    {
        return [
            'marks' => 'decimal:2',
            'max_marks' => 'decimal:2',
            'percentage' => 'decimal:2',
            'points' => 'decimal:2',
        ];
    }

    public function examination(): BelongsTo
    {
        return $this->belongsTo(Examination::class, 'examination_id');
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class, 'student_id');
    }

    public function schoolClass(): BelongsTo
    {
        return $this->belongsTo(SchoolClass::class, 'school_class_id');
    }

    public function subject(): BelongsTo
    {
        return $this->belongsTo(Subject::class, 'subject_id');
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}
