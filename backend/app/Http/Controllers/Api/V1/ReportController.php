<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Services\AttendanceService;
use App\Services\DashboardService;
use App\Services\FeeService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;

class ReportController extends Controller
{
    use ApiResponse;

    public function __construct(
        private readonly DashboardService $dashboardService,
        private readonly AttendanceService $attendanceService,
        private readonly FeeService $feeService
    ) {}

    public function dashboard(Request $request): JsonResponse
    {
        $data = $this->dashboardService->forUser($request->user());

        return $this->successResponse($data, 'Dashboard data retrieved.');
    }

    public function attendance(Request $request): JsonResponse
    {
        $report = $this->attendanceService->buildReport([
            'class_id' => $request->query('class_id'),
            'stream_id' => $request->query('stream_id'),
            'user_id' => $request->query('user_id'),
            'date_from' => $request->query('date_from'),
            'date_to' => $request->query('date_to'),
        ]);

        return $this->successResponse($report, 'Attendance report retrieved.');
    }

    public function fees(Request $request): JsonResponse
    {
        $report = $this->feeService->buildCollectionReport([
            'academic_year_id' => $request->query('academic_year_id'),
            'academic_term_id' => $request->query('academic_term_id'),
            'school_class_id' => $request->query('class_id'),
            'date_from' => $request->query('date_from'),
            'date_to' => $request->query('date_to'),
        ]);

        return $this->successResponse($report, 'Fee collection report retrieved.');
    }

    public function auditLogs(Request $request): JsonResponse
    {
        if (! Schema::hasTable('audit_logs')) {
            return response()->json([
                'success' => true,
                'message' => 'Audit logs are currently disabled.',
                'data' => [],
                'meta' => [
                    'current_page' => 1,
                    'last_page' => 1,
                    'per_page' => 25,
                    'total' => 0,
                ],
            ]);
        }

        $perPage = min(max((int) $request->query('per_page', 25), 1), 100);
        $logs = AuditLog::query()
            ->with('user:id,name,email')
            ->when($request->query('action'), fn ($q, $a) => $q->where('action', 'like', "%{$a}%"))
            ->latest('created_at')
            ->paginate($perPage);

        return response()->json([
            'success' => true,
            'message' => 'Audit logs retrieved.',
            'data' => $logs->items(),
            'meta' => [
                'current_page' => $logs->currentPage(),
                'last_page' => $logs->lastPage(),
                'per_page' => $logs->perPage(),
                'total' => $logs->total(),
            ],
        ]);
    }
}
