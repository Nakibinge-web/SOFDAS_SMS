<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TimetablePeriod extends Model
{
    protected $fillable = [
        'name',
        'start_time',
        'end_time',
        'sort_order',
        'is_break',
    ];

    protected function casts(): array
    {
        return [
            'is_break' => 'boolean',
        ];
    }

    public function entries(): HasMany
    {
        return $this->hasMany(TimetableEntry::class, 'period_id');
    }
}
