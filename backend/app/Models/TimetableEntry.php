<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TimetableEntry extends Model
{
    protected $fillable = [
        'academic_year_id',
        'academic_term_id',
        'school_class_id',
        'stream_id',
        'subject_id',
        'teacher_id',
        'period_id',
        'day_of_week',
        'room',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'academic_year_id' => 'integer',
            'academic_term_id' => 'integer',
            'school_class_id' => 'integer',
            'stream_id' => 'integer',
            'subject_id' => 'integer',
            'teacher_id' => 'integer',
            'period_id' => 'integer',
            'day_of_week' => 'integer',
        ];
    }

    public function academicYear(): BelongsTo
    {
        return $this->belongsTo(AcademicYear::class);
    }

    public function academicTerm(): BelongsTo
    {
        return $this->belongsTo(AcademicTerm::class);
    }

    public function schoolClass(): BelongsTo
    {
        return $this->belongsTo(SchoolClass::class, 'school_class_id');
    }

    public function stream(): BelongsTo
    {
        return $this->belongsTo(Stream::class, 'stream_id');
    }

    public function subject(): BelongsTo
    {
        return $this->belongsTo(Subject::class, 'subject_id');
    }

    public function teacher(): BelongsTo
    {
        return $this->belongsTo(Teacher::class, 'teacher_id');
    }

    public function period(): BelongsTo
    {
        return $this->belongsTo(TimetablePeriod::class, 'period_id');
    }
}
