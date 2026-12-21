<?php

namespace Tests\Feature\Api\V1;

use App\Models\AcademicYear;
use App\Models\Stream;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DemoDataSeeder;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SchoolCatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AcademicStructureAndGradingTest extends TestCase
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

    public function test_academic_year_creation_creates_strictly_three_terms_and_blocks_fourth_term(): void
    {
        $this->actingAsAdmin();

        // Default seeded year 2026 has 3 canonical terms
        $listRes = $this->getJson('/api/v1/academic-years')->assertOk();
        $seededYear = collect($listRes->json('data'))->firstWhere('name', '2026');
        $this->assertNotNull($seededYear);
        $this->assertSame(
            ['First Term', 'Second Term', 'Third Term'],
            collect($seededYear['terms'])->pluck('name')->all()
        );

        // Create a new academic year 2027 -> auto-provisions 3 terms
        $createRes = $this->postJson('/api/v1/academic-years', [
            'name' => '2027',
            'start_date' => '2027-01-01',
            'end_date' => '2027-12-31',
            'is_current' => false,
        ]);

        $createRes->assertCreated()
            ->assertJsonPath('success', true)
            ->assertJsonCount(3, 'data.terms');

        $year2027Id = (int) $createRes->json('data.id');
        $this->assertSame(
            ['First Term', 'Second Term', 'Third Term'],
            collect($createRes->json('data.terms'))->pluck('name')->all()
        );

        // Attempting to add a 4th term is rejected with 422
        $this->postJson('/api/v1/terms', [
            'academic_year_id' => $year2027Id,
            'name' => 'Fourth Term',
            'start_date' => '2027-12-20',
            'end_date' => '2027-12-30',
        ])->assertStatus(422);
    }

    public function test_students_are_attached_to_academic_year_and_filterable(): void
    {
        $this->actingAsAdmin();

        $year2027 = $this->postJson('/api/v1/academic-years', [
            'name' => '2027',
            'start_date' => '2027-01-01',
            'end_date' => '2027-12-31',
        ])->assertCreated()->json('data');

        $stream = Stream::query()->firstOrFail();

        $createStudent = $this->postJson('/api/v1/students', [
            'first_name' => 'Amina',
            'last_name' => 'Nakalema',
            'gender' => 'female',
            'date_of_birth' => '2012-04-10',
            'stream_id' => $stream->id,
            'academic_year_id' => $year2027['id'],
            'enrollment_date' => '2027-02-01',
            'status' => 'active',
        ]);

        $createStudent->assertCreated()
            ->assertJsonPath('data.academic_year_id', $year2027['id'])
            ->assertJsonPath('data.academic_year.name', '2027');

        // Filtering students by academic_year_id returns only students attached to 2027
        $filtered = $this->getJson("/api/v1/students?academic_year_id={$year2027['id']}")
            ->assertOk();

        $this->assertCount(1, $filtered->json('data'));
        $this->assertSame('Amina Nakalema', $filtered->json('data.0.full_name'));

        // Academic structure endpoint returns complete summary
        $this->getJson('/api/v1/academic-structure')
            ->assertOk()
            ->assertJsonPath('data.summary.terms_per_year', 3)
            ->assertJsonPath('data.summary.students_unassigned_year', 0);

        // Bulk assign students in class to year 2027
        $this->postJson("/api/v1/academic-years/{$year2027['id']}/assign-students", [
            'scope' => 'class',
            'class_id' => $stream->class_id,
        ])->assertOk()->assertJsonPath('success', true);

        $this->assertGreaterThan(
            1,
            Student::query()->where('academic_year_id', $year2027['id'])->count()
        );
    }

    public function test_default_grading_system_matches_exact_a_to_e_bands_and_supports_configuration(): void
    {
        $this->actingAsAdmin();

        $scalesRes = $this->getJson('/api/v1/grading-scales')->assertOk();
        $defaultScale = collect($scalesRes->json('data'))->firstWhere('is_default', true);
        $this->assertNotNull($defaultScale);
        $this->assertCount(5, $defaultScale['bands']);

        // Verify exact A-E evaluations
        $cases = [
            100 => 'A',
            80 => 'A',
            79 => 'B',
            70 => 'B',
            69 => 'C',
            60 => 'C',
            59 => 'D',
            50 => 'D',
            49 => 'E',
            0 => 'E',
        ];

        foreach ($cases as $score => $expectedGrade) {
            $this->postJson('/api/v1/grading-scales/evaluate', ['score' => $score])
                ->assertOk()
                ->assertJsonPath('data.grade', $expectedGrade);
        }

        // Overlapping bands rejected with 422
        $this->postJson('/api/v1/grading-scales', [
            'name' => 'Invalid Overlapping Scale',
            'bands' => [
                ['grade' => 'A', 'min_score' => 75, 'max_score' => 100],
                ['grade' => 'B', 'min_score' => 60, 'max_score' => 80],
            ],
        ])->assertStatus(422);

        // Valid custom grading scale succeeds
        $custom = $this->postJson('/api/v1/grading-scales', [
            'name' => 'Honors Scale',
            'description' => 'Custom scale',
            'bands' => [
                ['grade' => 'A', 'min_score' => 85, 'max_score' => 100, 'points' => 5, 'remark' => 'Distinction'],
                ['grade' => 'B', 'min_score' => 70, 'max_score' => 84, 'points' => 4, 'remark' => 'Credit'],
                ['grade' => 'C', 'min_score' => 0, 'max_score' => 69, 'points' => 2, 'remark' => 'Pass'],
            ],
        ]);

        $custom->assertCreated()->assertJsonCount(3, 'data.bands');

        $currentYear = AcademicYear::current();
        $this->assertNotNull($currentYear);
    }
}
