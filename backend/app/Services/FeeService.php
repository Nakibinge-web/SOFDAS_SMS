<?php

namespace App\Services;

use App\Models\AcademicTerm;
use App\Models\AcademicYear;
use App\Models\FeeStructure;
use App\Models\Payment;
use App\Models\Student;
use App\Models\StudentFee;
use App\Models\User;
use App\Support\Money;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class FeeService
{
    public function __construct(private readonly AuditService $audit) {}

    public function createStructure(array $data): FeeStructure
    {
        $amount = Money::normalize($data['amount']);

        $structure = FeeStructure::query()->create([
            'name' => trim($data['name']),
            'academic_year_id' => $data['academic_year_id'],
            'academic_term_id' => $data['academic_term_id'] ?? null,
            'school_class_id' => $data['school_class_id'] ?? null,
            'amount' => $amount,
            'due_date' => $data['due_date'] ?? null,
            'description' => $data['description'] ?? null,
            'is_mandatory' => (bool) ($data['is_mandatory'] ?? true),
        ]);

        $this->audit->log('fee_structure.created', $structure, null, $structure->toArray());

        return $structure->load(['academicYear', 'academicTerm', 'schoolClass']);
    }

    /**
     * Assigns a fee structure (or custom fee) to either an individual student or every active student in a class.
     * Uses exact BCMath decimal arithmetic throughout.
     *
     * @return Collection<int, StudentFee>
     */
    public function assignFee(array $data): Collection
    {
        return DB::transaction(function () use ($data): Collection {
            $structure = ! empty($data['fee_structure_id'])
                ? FeeStructure::query()->findOrFail($data['fee_structure_id'])
                : null;

            $amountDue = Money::normalize($data['amount_due'] ?? $structure?->amount ?? '0.00');
            $discount = Money::normalize($data['discount'] ?? '0.00');

            if (Money::compare($discount, $amountDue) > 0) {
                throw ValidationException::withMessages([
                    'discount' => ['Discount cannot exceed the amount due.'],
                ]);
            }

            $balance = Money::sub($amountDue, $discount);
            $status = Money::isZero($balance) ? 'paid' : 'unpaid';

            $yearId = $data['academic_year_id'] ?? $structure?->academic_year_id ?? AcademicYear::current()?->id;
            $termId = $data['academic_term_id'] ?? $structure?->academic_term_id ?? AcademicTerm::current()?->id;
            $description = $data['description'] ?? $structure?->name ?? 'School Fee';
            $dueDate = $data['due_date'] ?? $structure?->due_date?->toDateString();

            if (! empty($data['student_id'])) {
                $students = Student::query()->whereKey($data['student_id'])->get();
            } elseif (! empty($data['school_class_id'])) {
                $students = Student::query()
                    ->where('current_class_id', $data['school_class_id'])
                    ->where('status', 'active')
                    ->get();
            } else {
                throw ValidationException::withMessages([
                    'student_id' => ['Provide either a student_id or a school_class_id to assign fees.'],
                ]);
            }

            $created = collect();
            foreach ($students as $student) {
                $studentFee = StudentFee::query()->create([
                    'student_id' => $student->id,
                    'fee_structure_id' => $structure?->id,
                    'academic_year_id' => $yearId,
                    'academic_term_id' => $termId,
                    'description' => $description,
                    'amount_due' => $amountDue,
                    'discount' => $discount,
                    'amount_paid' => '0.00',
                    'balance' => $balance,
                    'due_date' => $dueDate,
                    'status' => $status,
                ]);
                $created->push($studentFee->load(['student', 'feeStructure', 'academicYear', 'academicTerm']));
            }

            $this->audit->log('fee.assigned', null, null, [
                'fee_structure_id' => $structure?->id,
                'count' => $created->count(),
                'amount_due' => $amountDue,
            ]);

            return $created;
        });
    }

    /**
     * Records a full or partial payment atomically inside a DB transaction using BCMath decimal arithmetic.
     */
    public function recordPayment(User $receiver, array $data): Payment
    {
        return DB::transaction(function () use ($receiver, $data): Payment {
            /** @var StudentFee $studentFee */
            $studentFee = StudentFee::query()
                ->whereKey($data['student_fee_id'])
                ->lockForUpdate()
                ->firstOrFail();

            $paymentAmount = Money::normalize($data['amount']);

            if (! Money::isPositive($paymentAmount)) {
                throw ValidationException::withMessages([
                    'amount' => ['Payment amount must be greater than zero.'],
                ]);
            }

            $currentBalance = Money::normalize($studentFee->balance);

            if (Money::isZero($currentBalance)) {
                throw ValidationException::withMessages([
                    'student_fee_id' => ['This fee item has already been paid in full.'],
                ]);
            }

            if (Money::compare($paymentAmount, $currentBalance) > 0) {
                throw ValidationException::withMessages([
                    'amount' => ["Payment amount ({$paymentAmount}) exceeds outstanding balance ({$currentBalance})."],
                ]);
            }

            $newAmountPaid = Money::add($studentFee->amount_paid, $paymentAmount);
            $netPayable = Money::sub($studentFee->amount_due, $studentFee->discount);
            $newBalance = Money::maxZero(Money::sub($netPayable, $newAmountPaid));
            $newStatus = Money::isZero($newBalance) ? 'paid' : 'partial';

            $payment = Payment::query()->create([
                'receipt_number' => $this->generateReceiptNumber(),
                'student_id' => $studentFee->student_id,
                'student_fee_id' => $studentFee->id,
                'amount' => $paymentAmount,
                'payment_method' => $data['payment_method'],
                'reference_number' => $data['reference_number'] ?? null,
                'payment_date' => $data['payment_date'] ?? now()->toDateString(),
                'notes' => $data['notes'] ?? null,
                'received_by' => $receiver->id,
            ]);

            $studentFee->update([
                'amount_paid' => $newAmountPaid,
                'balance' => $newBalance,
                'status' => $newStatus,
            ]);

            $this->audit->log('payment.recorded', $payment, null, [
                'receipt_number' => $payment->receipt_number,
                'student_id' => $payment->student_id,
                'amount' => $paymentAmount,
                'new_balance' => $newBalance,
                'status' => $newStatus,
            ], $receiver->id);

            return $payment->load(['student.currentClass', 'studentFee.academicYear', 'studentFee.academicTerm', 'receiver']);
        });
    }

    public function generateReceiptNumber(): string
    {
        $year = now()->format('Y');
        $prefix = "RCP-{$year}-";

        $latest = Payment::query()
            ->where('receipt_number', 'like', "{$prefix}%")
            ->orderByDesc('receipt_number')
            ->value('receipt_number');

        $next = 1;
        if ($latest) {
            $parts = explode('-', $latest);
            $next = ((int) end($parts)) + 1;
        }

        return sprintf('%s%05d', $prefix, $next);
    }

    public function buildCollectionReport(array $filters = []): array
    {
        $feeQuery = StudentFee::query();
        $paymentQuery = Payment::query();

        if (! empty($filters['academic_year_id'])) {
            $feeQuery->where('academic_year_id', $filters['academic_year_id']);
        }
        if (! empty($filters['academic_term_id'])) {
            $feeQuery->where('academic_term_id', $filters['academic_term_id']);
        }
        if (! empty($filters['school_class_id'])) {
            $feeQuery->whereHas('student', fn ($q) => $q->where('current_class_id', $filters['school_class_id']));
        }
        if (! empty($filters['date_from'])) {
            $paymentQuery->whereDate('payment_date', '>=', $filters['date_from']);
        }
        if (! empty($filters['date_to'])) {
            $paymentQuery->whereDate('payment_date', '<=', $filters['date_to']);
        }

        $totalBilled = '0.00';
        $totalDiscounts = '0.00';
        $totalCollected = '0.00';
        $totalOutstanding = '0.00';

        foreach ($feeQuery->get(['amount_due', 'discount', 'amount_paid', 'balance']) as $fee) {
            $totalBilled = Money::add($totalBilled, $fee->amount_due);
            $totalDiscounts = Money::add($totalDiscounts, $fee->discount);
            $totalCollected = Money::add($totalCollected, $fee->amount_paid);
            $totalOutstanding = Money::add($totalOutstanding, $fee->balance);
        }

        $netBilled = Money::sub($totalBilled, $totalDiscounts);
        $collectionRate = Money::isPositive($netBilled)
            ? Money::mul(Money::div($totalCollected, $netBilled), '100')
            : '0.00';

        $byMethod = [];
        foreach ($paymentQuery->get(['payment_method', 'amount']) as $pay) {
            $method = $pay->payment_method;
            $byMethod[$method] = Money::add($byMethod[$method] ?? '0.00', $pay->amount);
        }

        return [
            'currency' => (string) env('SMS_CURRENCY', 'USD'),
            'summary' => [
                'total_billed' => $totalBilled,
                'total_discounts' => $totalDiscounts,
                'net_billed' => $netBilled,
                'total_collected' => $totalCollected,
                'outstanding_fees' => $totalOutstanding,
                'collection_rate' => $collectionRate,
            ],
            'by_payment_method' => collect($byMethod)->map(fn ($total, $method) => [
                'payment_method' => $method,
                'total' => $total,
            ])->values()->all(),
        ];
    }
}
