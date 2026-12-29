<?php

namespace App\Support;

use InvalidArgumentException;

/**
 * Arbitrary-precision decimal monetary calculator backed by BCMath.
 * Avoids IEEE-754 floating-point drift on all fee and payment calculations.
 */
final class Money
{
    private const SCALE = 2;

    public static function normalize(string|int|float $amount): string
    {
        if (\is_float($amount)) {
            $raw = number_format($amount, self::SCALE, '.', '');
        } else {
            $raw = trim((string) $amount);
        }

        if (! preg_match('/^-?\d+(\.\d+)?$/', $raw)) {
            throw new InvalidArgumentException("Invalid monetary amount: {$raw}");
        }

        return bcadd($raw, '0', self::SCALE);
    }

    public static function add(string|int|float $a, string|int|float $b): string
    {
        return bcadd(self::normalize($a), self::normalize($b), self::SCALE);
    }

    public static function sub(string|int|float $a, string|int|float $b): string
    {
        return bcsub(self::normalize($a), self::normalize($b), self::SCALE);
    }

    public static function mul(string|int|float $a, string|int|float $b): string
    {
        return bcmul(self::normalize($a), self::normalize($b), self::SCALE);
    }

    public static function div(string|int|float $a, string|int|float $b): string
    {
        $divisor = self::normalize($b);
        if (bccomp($divisor, '0.00', self::SCALE) === 0) {
            throw new InvalidArgumentException('Division by zero in Money::div.');
        }

        return bcdiv(self::normalize($a), $divisor, self::SCALE);
    }

    public static function compare(string|int|float $a, string|int|float $b): int
    {
        return bccomp(self::normalize($a), self::normalize($b), self::SCALE);
    }

    public static function maxZero(string|int|float $a): string
    {
        $norm = self::normalize($a);

        return bccomp($norm, '0.00', self::SCALE) < 0 ? '0.00' : $norm;
    }

    public static function isPositive(string|int|float $a): bool
    {
        return bccomp(self::normalize($a), '0.00', self::SCALE) > 0;
    }

    public static function isZero(string|int|float $a): bool
    {
        return bccomp(self::normalize($a), '0.00', self::SCALE) === 0;
    }
}
