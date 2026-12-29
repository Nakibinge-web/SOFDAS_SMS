<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TimetableEntryResource extends JsonResource
{
    public const DAY_NAMES = [
        1 => 'Monday',
        2 => 'Tuesday',
        3 => 'Wednesday',
        4 => 'Thursday',
        5 => 'Friday',
        6 => 'Saturday',
        7 => 'Sunday',
    ];

    public const DAY_SHORT_NAMES = [
        1 => 'Mon',
        2 => 'Tue',
        3 => 'Wed',
        4 => 'Thu',
        5 => 'Fri',
        6 => 'Sat',
        7 => 'Sun',
    ];

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'academic_year_id' => $this->academic_year_id,
            'academic_year_name' => $this->whenLoaded('academicYear', fn () => $this->academicYear?->name),
            'academic_term_id' => $this->academic_term_id,
            'academic_term_name' => $this->whenLoaded('academicTerm', fn () => $this->academicTerm?->name),
            'school_class_id' => $this->school_class_id,
            'class_name' => $this->whenLoaded('schoolClass', fn () => $this->schoolClass?->name),
            'class_code' => $this->whenLoaded('schoolClass', fn () => $this->schoolClass?->code),
            'stream_id' => $this->stream_id,
            'stream_name' => $this->whenLoaded('stream', fn () => $this->stream?->name),
            'subject_id' => $this->subject_id,
            'subject_name' => $this->whenLoaded('subject', fn () => $this->subject?->name),
            'subject_code' => $this->whenLoaded('subject', fn () => $this->subject?->code),
            'subject_department' => $this->whenLoaded('subject', fn () => $this->subject?->department),
            'teacher_id' => $this->teacher_id,
            'teacher_name' => $this->whenLoaded('teacher', fn () => $this->teacher?->full_name),
            'teacher_employee_number' => $this->whenLoaded('teacher', fn () => $this->teacher?->employee_number),
            'period_id' => $this->period_id,
            'period_name' => $this->whenLoaded('period', fn () => $this->period?->name),
            'period_sort_order' => $this->whenLoaded('period', fn () => $this->period?->sort_order),
            'start_time' => $this->whenLoaded('period', fn () => $this->period?->start_time),
            'end_time' => $this->whenLoaded('period', fn () => $this->period?->end_time),
            'duration_minutes' => $this->whenLoaded('period', fn () => $this->period?->durationMinutes() ?? 0),
            'day_of_week' => (int) $this->day_of_week,
            'day_name' => self::DAY_NAMES[(int) $this->day_of_week] ?? (string) $this->day_of_week,
            'day_short_name' => self::DAY_SHORT_NAMES[(int) $this->day_of_week] ?? (string) $this->day_of_week,
            'room' => $this->room,
            'notes' => $this->notes,
        ];
    }
}
