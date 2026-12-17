<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class RecordPaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'student_fee_id' => ['required', 'exists:student_fees,id'],
            'amount' => ['required', 'regex:/^\d+(\.\d{1,2})?$/'],
            'payment_method' => ['required', 'in:cash,bank_transfer,mobile_money,cheque,card'],
            'reference_number' => ['nullable', 'string', 'max:100'],
            'payment_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:500'],
        ];
    }
}
