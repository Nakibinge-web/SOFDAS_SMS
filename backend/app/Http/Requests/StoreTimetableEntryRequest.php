<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreTimetableEntryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'academic_year_id' => ['required', 'exists:academic_years,id'],
            'academic_term_id' => ['nullable', 'exists:academic_terms,id'],
            'school_class_id' => ['required', 'exists:school_classes,id'],
            'stream_id' => ['nullable', 'exists:streams,id'],
            'subject_id' => ['required', 'exists:subjects,id'],
            'teacher_id' => ['required', 'exists:staff,id'],
            'period_id' => ['required', 'exists:timetable_periods,id'],
            'day_of_week' => ['required', 'integer', 'between:1,7'],
            'room' => ['nullable', 'string', 'max:50'],
        ];
    }
}
