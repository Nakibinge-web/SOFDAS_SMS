<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class RecordMarksRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'examination_id' => ['required', 'exists:examinations,id'],
            'school_class_id' => ['required', 'exists:school_classes,id'],
            'subject_id' => ['required', 'exists:subjects,id'],
            'student_id' => ['required_without:entries', 'exists:students,id'],
            'marks' => ['required_without:entries', 'numeric', 'min:0'],
            'max_marks' => ['nullable', 'numeric', 'gt:0'],
            'remark' => ['nullable', 'string', 'max:120'],
            'entries' => ['required_without:student_id', 'array', 'min:1'],
            'entries.*.student_id' => ['required', 'exists:students,id'],
            'entries.*.marks' => ['required', 'numeric', 'min:0'],
            'entries.*.max_marks' => ['nullable', 'numeric', 'gt:0'],
            'entries.*.remark' => ['nullable', 'string', 'max:120'],
        ];
    }
}
