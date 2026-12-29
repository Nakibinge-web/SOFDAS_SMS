<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BiometricAttendanceLog extends Model
{
    protected $table = 'biometric_attendance_logs';

    protected $fillable = [
        'biometric_data_id',
        'attendance_id',
        'student_id',
        'staff_id',
        'person_type',
        'event_type',
        'attendance_date',
        'scanned_at',
        'device_id',
        'message',
    ];

    protected function casts(): array
    {
        return [
            'attendance_date' => 'date',
            'scanned_at' => 'datetime',
        ];
    }

    public function biometricData(): BelongsTo
    {
        return $this->belongsTo(BiometricData::class, 'biometric_data_id');
    }

    public function attendance(): BelongsTo
    {
        return $this->belongsTo(Attendance::class, 'attendance_id');
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class, 'student_id');
    }

    public function staff(): BelongsTo
    {
        return $this->belongsTo(Staff::class, 'staff_id');
    }
}
