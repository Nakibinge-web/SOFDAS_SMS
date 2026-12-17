<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\RecordPaymentRequest;
use App\Http\Resources\PaymentResource;
use App\Models\Payment;
use App\Services\FeeService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PaymentController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly FeeService $feeService) {}

    public function index(Request $request): JsonResponse
    {
        $query = Payment::query()->with(['student.currentClass', 'studentFee', 'receiver']);

        $scopedIds = $request->user()->scopedStudentIds();
        if ($scopedIds !== null) {
            $query->whereIn('student_id', $scopedIds);
        }

        if ($studentId = $request->query('student_id')) {
            $query->where('student_id', $studentId);
        }
        if ($method = $request->query('payment_method')) {
            $query->where('payment_method', $method);
        }
        if ($dateFrom = $request->query('date_from')) {
            $query->whereDate('payment_date', '>=', $dateFrom);
        }
        if ($dateTo = $request->query('date_to')) {
            $query->whereDate('payment_date', '<=', $dateTo);
        }
        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('receipt_number', 'like', "%{$search}%")
                    ->orWhere('reference_number', 'like', "%{$search}%")
                    ->orWhereHas('student', fn ($sq) => $sq->where('first_name', 'like', "%{$search}%")
                        ->orWhere('last_name', 'like', "%{$search}%")
                        ->orWhere('admission_number', 'like', "%{$search}%"));
            });
        }

        $perPage = min(max((int) $request->query('per_page', 20), 1), 100);

        return $this->paginatedResponse($query->latest('payment_date')->latest('id')->paginate($perPage), PaymentResource::class, 'Payments retrieved.');
    }

    public function store(RecordPaymentRequest $request): JsonResponse
    {
        $payment = $this->feeService->recordPayment($request->user(), $request->validated());

        return $this->successResponse(new PaymentResource($payment), 'Payment recorded successfully.', 201);
    }

    public function show(Request $request, Payment $payment): JsonResponse
    {
        $scopedIds = $request->user()->scopedStudentIds();
        if ($scopedIds !== null && ! in_array($payment->student_id, $scopedIds, true)) {
            return $this->errorResponse('Forbidden. You cannot view this payment record.', 403);
        }

        $payment->load(['student.currentClass', 'studentFee.academicYear', 'studentFee.academicTerm', 'receiver']);

        return $this->successResponse(new PaymentResource($payment), 'Payment retrieved.');
    }

    public function receipt(Request $request, Payment $payment): JsonResponse
    {
        $scopedIds = $request->user()->scopedStudentIds();
        if ($scopedIds !== null && ! in_array($payment->student_id, $scopedIds, true)) {
            return $this->errorResponse('Forbidden. You cannot access this receipt.', 403);
        }

        $payment->load(['student.currentClass', 'studentFee.academicYear', 'studentFee.academicTerm', 'receiver']);

        return $this->successResponse([
            'school_name' => config('app.name'),
            'currency' => (string) env('SMS_CURRENCY', 'USD'),
            'receipt_number' => $payment->receipt_number,
            'payment_date' => $payment->payment_date?->toDateString(),
            'student' => [
                'admission_number' => $payment->student?->admission_number,
                'full_name' => $payment->student?->full_name,
                'class_name' => $payment->student?->currentClass?->name,
            ],
            'fee' => [
                'description' => $payment->studentFee?->description,
                'academic_year' => $payment->studentFee?->academicYear?->name,
                'academic_term' => $payment->studentFee?->academicTerm?->name,
                'amount_due' => (string) $payment->studentFee?->amount_due,
                'discount' => (string) $payment->studentFee?->discount,
                'total_paid_to_date' => (string) $payment->studentFee?->amount_paid,
                'remaining_balance' => (string) $payment->studentFee?->balance,
                'status' => $payment->studentFee?->status,
            ],
            'payment' => [
                'amount' => (string) $payment->amount,
                'payment_method' => $payment->payment_method,
                'reference_number' => $payment->reference_number,
                'notes' => $payment->notes,
                'received_by' => $payment->receiver?->name,
            ],
            'issued_at' => $payment->created_at?->toISOString(),
        ], 'Payment receipt generated.');
    }
}
