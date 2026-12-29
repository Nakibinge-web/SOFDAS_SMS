<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BiometricData extends Model
{
    public const PERSON_STUDENT = 'student';

    public const PERSON_STAFF = 'staff';

    public const FINGER_LABELS = [
        'right_thumb' => 'Right Thumb',
        'left_thumb' => 'Left Thumb',
        'right_index' => 'Right Index',
        'left_index' => 'Left Index',
        'right_middle' => 'Right Middle',
        'left_middle' => 'Left Middle',
    ];

    protected $table = 'biometric_data';

    protected $fillable = [
        'student_id',
        'staff_id',
        'person_type',
        'finger_label',
        'template_blob',
        'template_hash',
        'template_mime',
        'template_size',
        'device_id',
        'device_user_code',
        'quality_score',
        'status',
        'enrolled_by',
        'enrolled_at',
        'last_matched_at',
        'notes',
    ];

    /**
     * Never serialize raw binary BLOB bytes directly into JSON envelopes.
     */
    protected $hidden = [
        'template_blob',
    ];

    protected function casts(): array
    {
        return [
            'template_size' => 'integer',
            'quality_score' => 'integer',
            'enrolled_at' => 'datetime',
            'last_matched_at' => 'datetime',
        ];
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class, 'student_id');
    }

    public function staff(): BelongsTo
    {
        return $this->belongsTo(Staff::class, 'staff_id');
    }

    public function enroller(): BelongsTo
    {
        return $this->belongsTo(User::class, 'enrolled_by');
    }

    public function attendances(): HasMany
    {
        return $this->hasMany(Attendance::class, 'biometric_data_id');
    }

    public function logs(): HasMany
    {
        return $this->hasMany(BiometricAttendanceLog::class, 'biometric_data_id');
    }

    public function getFingerDisplayNameAttribute(): string
    {
        return self::FINGER_LABELS[$this->finger_label] ?? ucwords(str_replace('_', ' ', (string) $this->finger_label));
    }

    public function getPersonNameAttribute(): string
    {
        if ($this->student_id && $this->student) {
            return $this->student->full_name;
        }
        if ($this->staff_id && $this->staff) {
            return $this->staff->full_name;
        }

        return 'Unknown Person';
    }

    public function getPersonIdentifierAttribute(): ?string
    {
        if ($this->student_id && $this->student) {
            return $this->student->admission_number;
        }
        if ($this->staff_id && $this->staff) {
            return $this->staff->staff_number;
        }

        return null;
    }

    public function getPersonCategoryAttribute(): string
    {
        if ($this->student_id) {
            return 'student';
        }
        if ($this->staff_id && $this->staff) {
            return $this->staff->staff_category === Staff::CATEGORY_TEACHING ? 'teaching_staff' : 'non_teaching_staff';
        }

        return 'staff';
    }
}
