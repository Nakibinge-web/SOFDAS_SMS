<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AcademicTerm extends Model
{
    public const CANONICAL_TERMS = [
        1 => 'First Term',
        2 => 'Second Term',
        3 => 'Third Term',
    ];

    protected $fillable = [
        'academic_year_id',
        'term_number',
        'name',
        'start_date',
        'end_date',
        'is_current',
    ];

    protected function casts(): array
    {
        return [
            'term_number' => 'integer',
            'start_date' => 'date',
            'end_date' => 'date',
            'is_current' => 'boolean',
        ];
    }

    public function academicYear(): BelongsTo
    {
        return $this->belongsTo(AcademicYear::class);
    }

    public static function current(): ?self
    {
        return static::query()->where('is_current', true)->first()
            ?? static::query()->orderBy('term_number')->first();
    }

    public static function resolveTermNumber(string $name): ?int
    {
        $normalized = strtolower(trim($name));

        return match ($normalized) {
            'first term', 'term 1', '1st term' => 1,
            'second term', 'term 2', '2nd term' => 2,
            'third term', 'term 3', '3rd term' => 3,
            default => null,
        };
    }

    public static function canonicalName(int $termNumber): string
    {
        return self::CANONICAL_TERMS[$termNumber] ?? 'First Term';
    }
}
