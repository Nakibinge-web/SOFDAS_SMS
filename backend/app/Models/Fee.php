<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Fee extends Model
{
    protected $table = 'fees';

    protected $fillable = [
        'student_id',
        'fee_reference',
        'academic_year',
        'term',
        'description',
        'total_amount',
        'discount',
        'amount_paid',
        'balance',
        'currency',
        'due_date',
        'last_payment_date',
        'last_payment_method',
        'last_receipt_number',
        'status',
        'notes',
        'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'total_amount' => 'decimal:2',
            'discount' => 'decimal:2',
            'amount_paid' => 'decimal:2',
            'balance' => 'decimal:2',
            'due_date' => 'date',
            'last_payment_date' => 'date',
        ];
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    public function updatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
