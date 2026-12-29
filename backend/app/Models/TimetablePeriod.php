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
            'sort_order' => 'integer',
            'is_break' => 'boolean',
        ];
    }

    public function entries(): HasMany
    {
        return $this->hasMany(TimetableEntry::class, 'period_id');
    }

    public function durationMinutes(): int
    {
        $start = strtotime((string) $this->start_time);
        $end = strtotime((string) $this->end_time);

        if ($start === false || $end === false || $end <= $start) {
            return 0;
        }

        return (int) round(($end - $start) / 60);
    }
}
