<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class Admission extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'application_number',
        'student_id',
        'class_id',
        'stream_id',
        'first_name',
        'middle_name',
        'last_name',
        'gender',
        'date_of_birth',
        'email',
        'phone',
        'address',
        'previous_school',
        'guardian_name',
        'guardian_phone',
        'guardian_email',
        'guardian_relationship',
        'academic_year',
        'term',
        'application_date',
        'admission_date',
        'status',
        'remarks',
        'documents',
        'processed_by',
    ];

    protected function casts(): array
    {
        return [
            'date_of_birth' => 'date',
            'application_date' => 'date',
            'admission_date' => 'date',
            'documents' => 'array',
        ];
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    public function schoolClass(): BelongsTo
    {
        return $this->belongsTo(SchoolClass::class, 'class_id');
    }

    public function stream(): BelongsTo
    {
        return $this->belongsTo(Stream::class, 'stream_id');
    }

    public function processor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'processed_by');
    }

    public function getFullNameAttribute(): string
    {
        return trim(implode(' ', array_filter([$this->first_name, $this->middle_name, $this->last_name])));
    }
}
