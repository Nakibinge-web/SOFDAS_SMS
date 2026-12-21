<?php

namespace Tests\Feature\Api\V1;

use App\Models\AcademicTerm;
use App\Models\AcademicYear;
use App\Models\GradingScale;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\Subject;
use App\Models\User;
use Database\Seeders\DemoDataSeeder;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SchoolCatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ExaminationsAndResultsWorkflowTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(SchoolCatalogSeeder::class);
        $this->seed(DemoDataSeeder::class);
    }

    private function actingAsAdmin(): User
    {
        $admin = User::query()->where('email', 'admin@sms.local')->firstOrFail();
        Sanctum::actingAs($admin);

        return $admin;
    }

    public function test_full_examination_workflow_stores_in_exams_table_grades_calculates_report_cards_performance_and_history(): void
    {
        $this->actingAsAdmin();

        $year = AcademicYear::current();
        $this->assertNotNull($year);
        $term = AcademicTerm::query()->where('academic_year_id', $year->id)->where('term_number', 1)->firstOrFail();
        $scale = GradingScale::query()->where('is_default', true)->firstOrFail();

        // 1. Create Examination and verify it is stored in `exams` table
        $createExam = $this->postJson('/api/v1/examinations', [
            'name' => 'Mid-Term First Term 2026',
            'academic_year_id' => $year->id,
            'academic_term_id' => $term->id,
            'grading_scale_id' => $scale->id,
            'start_date' => '2026-03-10',
            'end_date' => '2026-03-14',
            'status' => 'ongoing',
        ]);

        $createExam->assertCreated()->assertJsonPath('success', true);
        $examId = (int) $createExam->json('data.id');

        $this->assertDatabaseHas('exams', [
            'id' => $examId,
            'name' => 'Mid-Term First Term 2026',
            'grading_scale_id' => $scale->id,
        ]);

        // 2. Record marks for two Senior 1 students across Mathematics & Physics
        $senior1 = SchoolClass::query()->where('code', 'S1')->firstOrFail();
        $s1Students = Student::query()
            ->whereHas('stream', fn ($q) => $q->where('class_id', $senior1->id))
            ->orderBy('id')
            ->get();
        $this->assertGreaterThanOrEqual(2, $s1Students->count());

        $studentA = $s1Students[0];
        $studentB = $s1Students[1];
        $math = Subject::query()->where('code', 'MTH101')->firstOrFail();
        $physics = Subject::query()->where('code', 'PHY101')->firstOrFail();

        $this->postJson('/api/v1/results', [
            'examination_id' => $examId,
            'school_class_id' => $senior1->id,
            'subject_id' => $math->id,
            'entries' => [
                ['student_id' => $studentA->id, 'marks' => 86, 'max_marks' => 100],
                ['student_id' => $studentB->id, 'marks' => 65, 'max_marks' => 100],
            ],
        ])->assertCreated()
            ->assertJsonPath('data.0.grade', 'A')
            ->assertJsonPath('data.1.grade', 'C');

        $this->postJson('/api/v1/results', [
            'examination_id' => $examId,
            'school_class_id' => $senior1->id,
            'subject_id' => $physics->id,
            'entries' => [
                ['student_id' => $studentA->id, 'marks' => 74, 'max_marks' => 100],
                ['student_id' => $studentB->id, 'marks' => 42, 'max_marks' => 100],
            ],
        ])->assertCreated()
            ->assertJsonPath('data.0.grade', 'B')
            ->assertJsonPath('data.1.grade', 'E');

        // 3. Generate Student Report Card -> verifies totals, averages, overall grade, class rank
        $rcRes = $this->getJson("/api/v1/results/report-card/{$examId}/{$studentA->id}")
            ->assertOk();

        $rcRes->assertJsonPath('data.summary.subjects_count', 2)
            ->assertJsonPath('data.summary.total_marks', '160.00')
            ->assertJsonPath('data.summary.total_max_marks', '200.00')
            ->assertJsonPath('data.summary.average_percentage', '80.00')
            ->assertJsonPath('data.summary.overall_grade', 'A')
            ->assertJsonPath('data.summary.class_rank', 1)
            ->assertJsonPath('data.summary.class_size', 2);

        // 4. View performance by class and subject
        $perfRes = $this->getJson("/api/v1/results/performance?examination_id={$examId}")
            ->assertOk();

        $perfRes->assertJsonPath('data.overall_summary.total_entries', 4)
            ->assertJsonPath('data.overall_summary.students_assessed', 2)
            ->assertJsonCount(1, 'data.by_class')
            ->assertJsonCount(2, 'data.by_subject')
            ->assertJsonCount(2, 'data.by_class_and_subject')
            ->assertJsonPath('data.top_students.0.student_id', $studentA->id);

        // 5. View individual student academic history
        $histRes = $this->getJson("/api/v1/students/{$studentA->id}/academic-history")
            ->assertOk();

        $this->assertGreaterThanOrEqual(1, $histRes->json('data.academic_summary.exams_taken'));
        $midTermEntry = collect($histRes->json('data.exam_history'))->firstWhere('examination_id', $examId);
        $this->assertNotNull($midTermEntry);
        $this->assertSame('160.00', $midTermEntry['total_marks']);
        $this->assertSame('80.00', $midTermEntry['average_percentage']);
        $this->assertSame('A', $midTermEntry['overall_grade']);

        // 6. Updating configurable grading scale recalculates stored exam grades
        $this->putJson("/api/v1/grading-scales/{$scale->id}", [
            'name' => $scale->name,
            'is_default' => true,
            'bands' => [
                ['grade' => 'A', 'min_score' => 90, 'max_score' => 100, 'points' => 5, 'remark' => 'Distinction'],
                ['grade' => 'B', 'min_score' => 75, 'max_score' => 89, 'points' => 4, 'remark' => 'Very Good'],
                ['grade' => 'C', 'min_score' => 60, 'max_score' => 74, 'points' => 3, 'remark' => 'Good'],
                ['grade' => 'D', 'min_score' => 50, 'max_score' => 59, 'points' => 2, 'remark' => 'Fair'],
                ['grade' => 'E', 'min_score' => 0, 'max_score' => 49, 'points' => 1, 'remark' => 'Needs Improvement'],
            ],
        ])->assertOk();

        // Student A's 86 in Math should now be recalculated from A to B
        $this->assertDatabaseHas('exam_results', [
            'examination_id' => $examId,
            'student_id' => $studentA->id,
            'subject_id' => $math->id,
            'grade' => 'B',
        ]);
    }
}
