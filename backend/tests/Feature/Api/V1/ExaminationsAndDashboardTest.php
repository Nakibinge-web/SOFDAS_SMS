<?php

namespace Tests\Feature\Api\V1;

use App\Models\Examination;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use Database\Seeders\DemoDataSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExaminationsAndDashboardTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(DemoDataSeeder::class);
    }

    public function test_marks_auto_grading_and_report_card_generation(): void
    {
        $admin = User::query()->where('email', 'admin@sms.local')->firstOrFail();
        $exam = Examination::query()->firstOrFail();
        $grade1 = SchoolClass::query()->where('code', 'G1')->firstOrFail();
        $sci = Subject::query()->where('code', 'SCI101')->firstOrFail();
        $student1 = Student::query()->where('admission_number', 'SMS-2026-0001')->firstOrFail();
        $student3 = Student::query()->where('admission_number', 'SMS-2026-0003')->firstOrFail();

        $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/results', [
                'examination_id' => $exam->id,
                'school_class_id' => $grade1->id,
                'subject_id' => $sci->id,
                'entries' => [
                    ['student_id' => $student1->id, 'marks' => 92, 'max_marks' => 100],
                    ['student_id' => $student3->id, 'marks' => 64, 'max_marks' => 100],
                ],
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.0.grade', 'A')
            ->assertJsonPath('data.1.grade', 'C');

        $reportCard = $this->actingAs($admin, 'sanctum')
            ->getJson("/api/v1/results/report-card/{$exam->id}/{$student1->id}")
            ->assertOk()
            ->assertJsonPath('data.summary.subjects_count', 3)
            ->assertJsonPath('data.summary.overall_grade', 'A')
            ->assertJsonPath('data.summary.class_rank', 1);

        $this->assertSame('256.00', $reportCard->json('data.summary.total_marks'));
    }

    public function test_all_role_dashboards_return_role_specific_payloads(): void
    {
        $roleAccounts = [
            'admin@sms.local' => 'admin',
            'teacher@sms.local' => 'teacher',
            'accountant@sms.local' => 'accountant',
            'student@sms.local' => 'student',
            'parent@sms.local' => 'parent',
        ];

        foreach ($roleAccounts as $email => $expectedRole) {
            $user = User::query()->where('email', $email)->firstOrFail();
            $this->actingAs($user, 'sanctum')
                ->getJson('/api/v1/reports/dashboard')
                ->assertOk()
                ->assertJsonPath('data.role', $expectedRole);
        }
    }
}
