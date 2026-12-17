<?php

namespace Tests\Feature\Api\V1;

use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DemoDataSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class StudentManagementTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(DemoDataSeeder::class);
        $this->admin = User::query()->where('email', 'admin@sms.local')->firstOrFail();
    }

    public function test_admin_can_crud_student_with_auto_admission_number_and_guardian(): void
    {
        $class = SchoolClass::query()->where('code', 'G1')->firstOrFail();

        $create = $this->actingAs($this->admin, 'sanctum')
            ->postJson('/api/v1/students', [
                'first_name' => 'Amina',
                'last_name' => 'Nakalema',
                'gender' => 'female',
                'date_of_birth' => '2014-07-19',
                'email' => 'amina.nakalema@sms.local',
                'phone' => '+1555444333',
                'address' => '18 Acacia Close',
                'current_class_id' => $class->id,
                'create_user_account' => true,
                'guardians' => [
                    [
                        'first_name' => 'Joseph',
                        'last_name' => 'Nakalema',
                        'phone' => '+1555444300',
                        'relationship' => 'father',
                        'is_primary' => true,
                    ],
                ],
            ]);

        $create->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.first_name', 'Amina');

        $admission = $create->json('data.admission_number');
        $studentId = $create->json('data.id');
        $this->assertMatchesRegularExpression('/^SMS-\d{4}-\d{4}$/', $admission);

        // Search and filter
        $this->actingAs($this->admin, 'sanctum')
            ->getJson('/api/v1/students?search=Amina&class_id='.$class->id)
            ->assertOk()
            ->assertJsonCount(1, 'data');

        // Update
        $this->actingAs($this->admin, 'sanctum')
            ->putJson("/api/v1/students/{$studentId}", [
                'address' => '99 Palm Avenue',
            ])
            ->assertOk()
            ->assertJsonPath('data.address', '99 Palm Avenue');

        // Academic history
        $this->actingAs($this->admin, 'sanctum')
            ->getJson("/api/v1/students/{$studentId}/academic-history")
            ->assertOk()
            ->assertJsonPath('data.student.id', $studentId);

        // Deactivate
        $this->actingAs($this->admin, 'sanctum')
            ->deleteJson("/api/v1/students/{$studentId}")
            ->assertOk();

        $this->assertEquals('inactive', Student::query()->findOrFail($studentId)->status);
    }

    public function test_admin_can_upload_student_photo_and_import_csv(): void
    {
        Storage::fake('public');
        $student = Student::query()->firstOrFail();

        // 1x1 valid PNG binary so test does not depend on GD extension
        $pngBinary = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=');
        $photo = UploadedFile::fake()->createWithContent('avatar.png', $pngBinary);

        $this->actingAs($this->admin, 'sanctum')
            ->postJson("/api/v1/students/{$student->id}/photo", [
                'photo' => $photo,
            ])
            ->assertOk()
            ->assertJsonPath('success', true);

        $student->refresh();
        $this->assertNotNull($student->photo_path);
        Storage::disk('public')->assertExists($student->photo_path);

        // CSV bulk import
        $csvContent = "first_name,last_name,gender,date_of_birth,email,phone\n"
            ."Peter,Lule,male,2013-04-11,peter.lule@sms.local,+1555111222\n"
            ."Esther,Kirabo,female,2014-08-22,esther.kirabo@sms.local,+1555111223\n";
        $csvFile = UploadedFile::fake()->createWithContent('students.csv', $csvContent);

        $this->actingAs($this->admin, 'sanctum')
            ->postJson('/api/v1/students/import-csv', [
                'file' => $csvFile,
            ])
            ->assertOk()
            ->assertJsonPath('data.imported', 2)
            ->assertJsonPath('data.failed', 0);
    }
}
