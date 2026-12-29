<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AcademicCalendarEvent extends Model
{
    public const EVENT_TYPES = [
        'special_event' => 'Special Event',
        'academic' => 'Academic Milestone',
        'examination' => 'Examination',
        'holiday' => 'Holiday / Break',
        'sports' => 'Sports & Co-Curricular',
        'meeting' => 'Meeting / PTA',
        'deadline' => 'Deadline',
    ];

    public const AUDIENCES = [
        'all' => 'Whole School',
        'students' => 'Students',
        'teachers' => 'Teachers',
        'staff' => 'All Staff',
        'parents' => 'Parents / Guardians',
    ];

    public const COLORS = [
        'blue',
        'emerald',
        'amber',
        'rose',
        'indigo',
        'violet',
        'slate',
    ];

    protected $table = 'academic_calendar_events';

    protected $fillable = [
        'academic_year_id',
        'academic_term_id',
        'title',
        'description',
        'event_date',
        'end_date',
        'start_time',
        'end_time',
        'is_all_day',
        'event_type',
        'color',
        'location',
        'audience',
        'is_school_closed',
        'created_by',
        'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'event_date' => 'date',
            'end_date' => 'date',
            'is_all_day' => 'boolean',
            'is_school_closed' => 'boolean',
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

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    public function getEventTypeLabelAttribute(): string
    {
        return self::EVENT_TYPES[$this->event_type] ?? ucwords(str_replace('_', ' ', (string) $this->event_type));
    }

    public function getAudienceLabelAttribute(): string
    {
        return self::AUDIENCES[$this->audience] ?? ucwords(str_replace('_', ' ', (string) $this->audience));
    }

    public function getEffectiveEndDateAttribute(): ?string
    {
        return ($this->end_date ?? $this->event_date)?->toDateString();
    }

    /**
     * Filter events overlapping [startDate, endDate] inclusive.
     */
    public function scopeOverlappingRange(Builder $query, string $startDate, string $endDate): Builder
    {
        return $query->whereDate('event_date', '<=', $endDate)
            ->where(function (Builder $q) use ($startDate) {
                $q->whereDate('end_date', '>=', $startDate)
                    ->orWhere(function (Builder $single) use ($startDate) {
                        $single->whereNull('end_date')
                            ->whereDate('event_date', '>=', $startDate);
                    });
            });
    }
}
