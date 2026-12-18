<?php

namespace Tests\Unit;

use App\Support\Money;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

class MoneyTest extends TestCase
{
    public function test_normalizes_and_calculates_decimal_values(): void
    {
        $this->assertSame('100.30', Money::normalize('100.300'));
        $this->assertSame('100.30', Money::add('40.10', '60.20'));
        $this->assertSame('60.20', Money::sub('100.30', '40.10'));
        $this->assertSame('0.00', Money::sub('40.10', '40.10'));
    }

    public function test_rejects_invalid_amount_and_zero_divisor(): void
    {
        $this->expectException(InvalidArgumentException::class);
        Money::normalize('not-money');
    }

    public function test_division_by_zero_is_rejected(): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('Division by zero');
        Money::div('100.00', '0');
    }

    public function test_overflow_zero_and_positive_helpers(): void
    {
        $this->assertSame('0.00', Money::maxZero('-10.00'));
        $this->assertTrue(Money::isPositive('0.01'));
        $this->assertTrue(Money::isZero('-0.00'));
    }
}
