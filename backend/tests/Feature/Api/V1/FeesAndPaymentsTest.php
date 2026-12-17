<?php

namespace Tests\Feature\Api\V1;

use App\Models\AcademicTerm;
use App\Models\AcademicYear;
use App\Models\Student;
use App\Models\StudentFee;
use App\Models\User;
use Database\Seeders\DemoDataSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FeesAndPaymentsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(DemoDataSeeder::class);
    }

    public function test_exact_decimal_partial_payments_prevent_overpayment_and_issue_receipt(): void
    {
        $accountant = User::query()->where('email', 'accountant@sms.local')->firstOrFail();
        $student = Student::query()->where('admission_number', 'SMS-2026-0003')->firstOrFail();
        $year = AcademicYear::current();
        $term = AcademicTerm::current();

        // Create fee structure with fractional cents (classic float drift test: 100.30)
        $structure = $this->actingAs($accountant, 'sanctum')
            ->postJson('/api/v1/fees/structures', [
                'name' => 'Lab & Exam Fee',
                'academic_year_id' => $year->id,
                'academic_term_id' => $term->id,
                'amount' => '100.30',
            ])
            ->assertStatus(201);

        $assigned = $this->actingAs($accountant, 'sanctum')
            ->postJson('/api/v1/fees/assign', [
                'fee_structure_id' => $structure->json('data.id'),
                'student_id' => $student->id,
                'discount' => '0.00',
            ])
            ->assertStatus(201);

        $studentFeeId = $assigned->json('data.0.id');

        // Partial payment 1: 40.10 -> balance 60.20
        $pay1 = $this->actingAs($accountant, 'sanctum')
            ->postJson('/api/v1/payments', [
                'student_fee_id' => $studentFeeId,
                'amount' => '40.10',
                'payment_method' => 'mobile_money',
                'reference_number' => 'MM-1001',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.amount', '40.10');

        $fee = StudentFee::query()->findOrFail($studentFeeId);
        $this->assertSame('40.10', (string) $fee->amount_paid);
        $this->assertSame('60.20', (string) $fee->balance);
        $this->assertSame('partial', $fee->status);

        // Overpayment attempt (60.21 > 60.20) -> rejected
        $this->actingAs($accountant, 'sanctum')
            ->postJson('/api/v1/payments', [
                'student_fee_id' => $studentFeeId,
                'amount' => '60.21',
                'payment_method' => 'cash',
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['amount']);

        // Exact final payment 2: 60.20 -> balance 0.00, status paid
        $pay2 = $this->actingAs($accountant, 'sanctum')
            ->postJson('/api/v1/payments', [
                'student_fee_id' => $studentFeeId,
                'amount' => '60.20',
                'payment_method' => 'cash',
            ])
            ->assertStatus(201);

        $fee->refresh();
        $this->assertSame('100.30', (string) $fee->amount_paid);
        $this->assertSame('0.00', (string) $fee->balance);
        $this->assertSame('paid', $fee->status);

        // Receipt check
        $this->actingAs($accountant, 'sanctum')
            ->getJson('/api/v1/payments/'.$pay2->json('data.id').'/receipt')
            ->assertOk()
            ->assertJsonPath('data.fee.remaining_balance', '0.00')
            ->assertJsonPath('data.payment.amount', '60.20');

        // Fee collection report
        $this->actingAs($accountant, 'sanctum')
            ->getJson('/api/v1/reports/fees')
            ->assertOk()
            ->assertJsonStructure(['data' => ['summary' => ['total_billed', 'total_collected', 'outstanding_fees', 'collection_rate']]]);
    }
}
