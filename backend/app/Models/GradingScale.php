<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class GradingScale extends Model
{
    protected $fillable = [
        'name',
        'is_default',
        'description',
    ];

    protected function casts(): array
    {
        return [
            'is_default' => 'boolean',
        ];
    }

    public function bands(): HasMany
    {
        return $this->hasMany(GradingScaleBand::class)->orderByDesc('min_score');
    }

    public function examinations(): HasMany
    {
        return $this->hasMany(Examination::class);
    }
}
