<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Attendance extends Model
{
    public const SOURCE_MANUAL = 'manual';

    public const SOURCE_BIOMETRIC = 'biometric';

    public const STATE_CAME_IN = 'came_in';

    public const STATE_GONE_OUT = 'gone_out';

    public const STATE_AUTO_RESET = 'auto_reset_missed_out';

    protected $table = 'attendance';

    protected $fillable = [
        'user_id',
        'student_id',
        'staff_id',
        'biometric_data_id',
        'stream_id',
        'subject_id',
        'attendance_date',
        'session',
        'source',
        'check_in_time',
        'check_out_time',
        'status',
        'biometric_state',
        'device_id',
        'auto_reset_at',
        'remarks',
        'recorded_by',
    ];

    protected function casts(): array
    {
        return [
            'attendance_date' => 'date',
            'auto_reset_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class, 'student_id');
    }

    public function staff(): BelongsTo
    {
        return $this->belongsTo(Staff::class, 'staff_id');
    }

    public function biometricData(): BelongsTo
    {
        return $this->belongsTo(BiometricData::class, 'biometric_data_id');
    }

    public function stream(): BelongsTo
    {
        return $this->belongsTo(Stream::class, 'stream_id');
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
