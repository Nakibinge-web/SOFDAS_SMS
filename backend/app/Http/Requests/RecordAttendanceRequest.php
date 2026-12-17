<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class RecordAttendanceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'stream_id' => ['nullable', 'exists:streams,id'],
            'subject_id' => ['nullable', 'exists:subjects,id'],
            'attendance_date' => ['required', 'date'],
            'session' => ['nullable', 'in:full_day,morning,afternoon,lesson'],
            'allow_update' => ['nullable', 'boolean'],
            'user_id' => ['nullable', 'exists:users,id'],
            'student_id' => ['nullable', 'exists:students,id'],
            'status' => ['required_without:records', 'in:present,absent,late,excused'],
            'check_in_time' => ['nullable', 'string', 'max:10'],
            'check_out_time' => ['nullable', 'string', 'max:10'],
            'remarks' => ['nullable', 'string', 'max:255'],
            'records' => ['required_without_all:user_id,student_id', 'array', 'min:1'],
            'records.*.user_id' => ['nullable', 'exists:users,id'],
            'records.*.student_id' => ['nullable', 'exists:students,id'],
            'records.*.stream_id' => ['nullable', 'exists:streams,id'],
            'records.*.status' => ['required', 'in:present,absent,late,excused'],
            'records.*.check_in_time' => ['nullable', 'string', 'max:10'],
            'records.*.check_out_time' => ['nullable', 'string', 'max:10'],
            'records.*.remarks' => ['nullable', 'string', 'max:255'],
        ];
    }
}
