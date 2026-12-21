<?php

namespace Tests\Feature\Api\V1;

use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\Stream;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\User;
use Database\Seeders\DemoDataSeeder;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SchoolCatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class StaffAndTeacherManagementTest extends TestCase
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

    public function test_admin_can_view_and_edit_individual_staff_member_and_sync_teacher(): void
    {
        $this->actingAsAdmin();

        $createRes = $this->postJson('/api/v1/staff', [
            'first_name' => 'Peter',
            'last_name' => 'Okello',
            'email' => 'peter.okello@sms.local',
            'password' => 'Password@123',
            'staff_category' => 'teaching',
            'department' => 'Sciences',
            'designation' => 'Physics Teacher',
            'qualification' => 'B.Sc. Education',
            'employment_type' => 'full_time',
            'hire_date' => '2026-01-10',
            'roles' => ['teacher'],
        ]);

        $createRes->assertCreated()->assertJsonPath('success', true);
        $staffId = (int) $createRes->json('data.id');
        $teacherId = (int) $createRes->json('data.teacher_id');
        $this->assertGreaterThan(0, $teacherId);

        // View individual staff details
        $this->getJson("/api/v1/staff/{$staffId}")
            ->assertOk()
            ->assertJsonPath('data.full_name', 'Peter Okello')
            ->assertJsonPath('data.teacher_id', $teacherId)
            ->assertJsonPath('data.department', 'Sciences');

        // Edit staff details including email, department, and designation
        $updateRes = $this->putJson("/api/v1/staff/{$staffId}", [
            'first_name' => 'Peter',
            'last_name' => 'Okello-Wamala',
            'email' => 'peter.wamala@sms.local',
            'phone' => '+256701998877',
            'department' => 'STEM',
            'designation' => 'Head of Physics',
            'staff_category' => 'teaching',
            'status' => 'active',
            'roles' => ['class_teacher'],
        ]);

        $updateRes->assertOk()
            ->assertJsonPath('data.full_name', 'Peter Okello-Wamala')
            ->assertJsonPath('data.email', 'peter.wamala@sms.local')
            ->assertJsonPath('data.department', 'STEM')
            ->assertJsonPath('data.designation', 'Head of Physics');

        // Verify synced teacher and user records
        $teacher = Teacher::query()->findOrFail($teacherId);
        $this->assertSame('Okello-Wamala', $teacher->last_name);
        $this->assertSame('peter.wamala@sms.local', $teacher->email);
        $this->assertSame('STEM', $teacher->department);
    }

    public function test_teacher_can_be_assigned_multiple_classes_streams_and_subjects_at_once(): void
    {
        $this->actingAsAdmin();

        $teacher = Teacher::query()->firstOrFail();

        $classes = SchoolClass::query()->with('streams')->orderBy('level')->take(2)->get();
        $this->assertCount(2, $classes);

        $streamIds = $classes->flatMap(fn (SchoolClass $c) => $c->streams->pluck('id'))->map(fn ($id) => (int) $id)->values()->all();
        $this->assertGreaterThanOrEqual(3, count($streamIds));

        $subjectIds = Subject::query()->orderBy('id')->take(3)->pluck('id')->map(fn ($id) => (int) $id)->values()->all();
        $this->assertCount(3, $subjectIds);

        $classTeacherStreamId = $streamIds[0];

        $res = $this->putJson("/api/v1/teachers/{$teacher->id}/assignments", [
            'stream_ids' => $streamIds,
            'class_teacher_stream_ids' => [$classTeacherStreamId],
            'subject_ids' => $subjectIds,
            'mode' => 'sync',
        ]);

        $res->assertOk()
            ->assertJsonPath('success', true);

        $returnedStreams = $res->json('data.streams');
        $returnedSubjects = $res->json('data.subjects');

        $this->assertCount(count($streamIds), $returnedStreams);
        $this->assertCount(count($subjectIds), $returnedSubjects);

        $assignedClassIds = collect($returnedStreams)->pluck('class_id')->unique()->values()->all();
        $this->assertCount(2, $assignedClassIds);

        $ctEntry = collect($returnedStreams)->firstWhere('id', $classTeacherStreamId);
        $this->assertTrue((bool) ($ctEntry['is_class_teacher'] ?? false));

        // Verify via GET /teachers/{teacher}
        $this->getJson("/api/v1/teachers/{$teacher->id}")
            ->assertOk()
            ->assertJsonCount(count($streamIds), 'data.streams')
            ->assertJsonCount(count($subjectIds), 'data.subjects');
    }

    public function test_admin_can_delete_staff_and_teachers_and_cannot_delete_own_account(): void
    {
        $admin = $this->actingAsAdmin();

        // Guard against deleting own staff record if one exists
        $ownStaff = Staff::query()->where('user_id', $admin->id)->first();
        if ($ownStaff) {
            $this->deleteJson("/api/v1/staff/{$ownStaff->id}")
                ->assertStatus(422);
        }

        // Create and delete a teaching staff member -> deletes both staff & teacher records
        $createTeaching = $this->postJson('/api/v1/staff', [
            'first_name' => 'Grace',
            'last_name' => 'Achieng',
            'email' => 'grace.achieng@sms.local',
            'password' => 'Password@123',
            'staff_category' => 'teaching',
            'roles' => ['teacher'],
        ])->assertCreated();

        $staffId = (int) $createTeaching->json('data.id');
        $teacherId = (int) $createTeaching->json('data.teacher_id');

        $this->deleteJson("/api/v1/staff/{$staffId}")
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertSoftDeleted('staff', ['id' => $staffId]);
        $this->assertSoftDeleted('teachers', ['id' => $teacherId]);

        // Create another teacher and delete via DELETE /api/v1/teachers/{teacher}
        $createTeacher2 = $this->postJson('/api/v1/staff', [
            'first_name' => 'David',
            'last_name' => 'Ssemakula',
            'email' => 'david.ssemakula@sms.local',
            'password' => 'Password@123',
            'staff_category' => 'teaching',
            'roles' => ['teacher'],
        ])->assertCreated();

        $staff2Id = (int) $createTeacher2->json('data.id');
        $teacher2Id = (int) $createTeacher2->json('data.teacher_id');

        $this->deleteJson("/api/v1/teachers/{$teacher2Id}")
            ->assertOk()
            ->assertJsonPath('success', true);

        $this->assertSoftDeleted('teachers', ['id' => $teacher2Id]);
        $this->assertSoftDeleted('staff', ['id' => $staff2Id]);
    }
}
