<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class TimetableDay extends Model
{
    public const DEFAULT_DAYS = [
        1 => ['name' => 'Monday', 'short_name' => 'Mon', 'is_active' => true, 'sort_order' => 1],
        2 => ['name' => 'Tuesday', 'short_name' => 'Tue', 'is_active' => true, 'sort_order' => 2],
        3 => ['name' => 'Wednesday', 'short_name' => 'Wed', 'is_active' => true, 'sort_order' => 3],
        4 => ['name' => 'Thursday', 'short_name' => 'Thu', 'is_active' => true, 'sort_order' => 4],
        5 => ['name' => 'Friday', 'short_name' => 'Fri', 'is_active' => true, 'sort_order' => 5],
        6 => ['name' => 'Saturday', 'short_name' => 'Sat', 'is_active' => false, 'sort_order' => 6],
        7 => ['name' => 'Sunday', 'short_name' => 'Sun', 'is_active' => false, 'sort_order' => 7],
    ];

    protected $fillable = [
        'day_of_week',
        'name',
        'short_name',
        'is_active',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'day_of_week' => 'integer',
            'is_active' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    public static function ensureDefaults(): void
    {
        foreach (self::DEFAULT_DAYS as $dayOfWeek => $defaults) {
            self::query()->firstOrCreate(
                ['day_of_week' => $dayOfWeek],
                $defaults
            );
        }
    }
}
