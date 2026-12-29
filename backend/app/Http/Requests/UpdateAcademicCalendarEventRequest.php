<?php

namespace App\Http\Requests;

use App\Models\AcademicCalendarEvent;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateAcademicCalendarEventRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $nullable = ['description', 'end_date', 'start_time', 'end_time', 'location', 'academic_year_id', 'academic_term_id'];
        $merged = [];
        foreach ($nullable as $field) {
            if ($this->has($field) && is_string($this->input($field)) && trim($this->input($field)) === '') {
                $merged[$field] = null;
            }
        }
        if ($merged !== []) {
            $this->merge($merged);
        }
    }

    public function rules(): array
    {
        return [
            'academic_year_id' => ['nullable', 'integer', 'exists:academic_years,id'],
            'academic_term_id' => ['nullable', 'integer', 'exists:academic_terms,id'],
            'title' => ['sometimes', 'required', 'string', 'max:160'],
            'description' => ['nullable', 'string', 'max:2000'],
            'event_date' => ['sometimes', 'required', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:event_date'],
            'is_all_day' => ['nullable', 'boolean'],
            'start_time' => ['nullable', 'regex:/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/'],
            'end_time' => ['nullable', 'regex:/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/'],
            'event_type' => ['sometimes', 'required', 'string', Rule::in(array_keys(AcademicCalendarEvent::EVENT_TYPES))],
            'color' => ['nullable', 'string', Rule::in(AcademicCalendarEvent::COLORS)],
            'location' => ['nullable', 'string', 'max:120'],
            'audience' => ['nullable', 'string', Rule::in(array_keys(AcademicCalendarEvent::AUDIENCES))],
            'is_school_closed' => ['nullable', 'boolean'],
        ];
    }
}
