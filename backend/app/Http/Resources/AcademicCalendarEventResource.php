<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AcademicCalendarEventResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $startDate = $this->event_date?->toDateString();
        $endDate = $this->end_date?->toDateString();
        $effectiveEnd = $endDate ?: $startDate;

        return [
            'id' => $this->id,
            'academic_year_id' => $this->academic_year_id,
            'academic_year_name' => $this->whenLoaded('academicYear', fn () => $this->academicYear?->name),
            'academic_term_id' => $this->academic_term_id,
            'academic_term_name' => $this->whenLoaded('academicTerm', fn () => $this->academicTerm?->name),
            'title' => $this->title,
            'description' => $this->description,
            'event_date' => $startDate,
            'end_date' => $endDate,
            'effective_end_date' => $effectiveEnd,
            'is_multi_day' => $endDate !== null && $startDate !== null && $endDate > $startDate,
            'start_time' => $this->start_time,
            'end_time' => $this->end_time,
            'is_all_day' => (bool) $this->is_all_day,
            'event_type' => $this->event_type,
            'event_type_label' => $this->event_type_label,
            'color' => $this->color ?: 'blue',
            'location' => $this->location,
            'audience' => $this->audience ?: 'all',
            'audience_label' => $this->audience_label,
            'is_school_closed' => (bool) $this->is_school_closed,
            'created_by' => $this->created_by,
            'created_by_name' => $this->whenLoaded('creator', fn () => $this->creator?->name),
            'updated_by' => $this->updated_by,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
