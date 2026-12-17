<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TimetableEntryResource extends JsonResource
{
    private const DAY_NAMES = [
        1 => 'Monday',
        2 => 'Tuesday',
        3 => 'Wednesday',
        4 => 'Thursday',
        5 => 'Friday',
        6 => 'Saturday',
        7 => 'Sunday',
    ];

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'academic_year_id' => $this->academic_year_id,
            'academic_term_id' => $this->academic_term_id,
            'school_class_id' => $this->school_class_id,
            'class_name' => $this->whenLoaded('schoolClass', fn () => $this->schoolClass?->name),
            'stream_id' => $this->stream_id,
            'stream_name' => $this->whenLoaded('stream', fn () => $this->stream?->name),
            'subject_id' => $this->subject_id,
            'subject_name' => $this->whenLoaded('subject', fn () => $this->subject?->name),
            'subject_code' => $this->whenLoaded('subject', fn () => $this->subject?->code),
            'teacher_id' => $this->teacher_id,
            'teacher_name' => $this->whenLoaded('teacher', fn () => $this->teacher?->full_name),
            'period_id' => $this->period_id,
            'period_name' => $this->whenLoaded('period', fn () => $this->period?->name),
            'start_time' => $this->whenLoaded('period', fn () => $this->period?->start_time),
            'end_time' => $this->whenLoaded('period', fn () => $this->period?->end_time),
            'day_of_week' => $this->day_of_week,
            'day_name' => self::DAY_NAMES[$this->day_of_week] ?? (string) $this->day_of_week,
            'room' => $this->room,
        ];
    }
}
