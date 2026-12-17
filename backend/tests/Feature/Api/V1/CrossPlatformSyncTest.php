<?php

namespace Tests\Feature\Api\V1;

use App\Models\SchoolClass;
use Database\Seeders\DemoDataSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CrossPlatformSyncTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(DemoDataSeeder::class);
    }

    public function test_data_created_on_web_is_immediately_accessible_on_desktop_and_android_mobile(): void
    {
        // Authenticate same admin across Web, Desktop, and Android Mobile
        $webToken = $this->withHeaders(['X-Client-Platform' => 'web'])
            ->postJson('/api/v1/auth/login', [
                'email' => 'admin@sms.local',
                'password' => 'Password@123',
                'device_name' => 'web',
            ])->assertOk()->json('data.token');

        $desktopToken = $this->withHeaders(['X-Client-Platform' => 'desktop'])
            ->postJson('/api/v1/auth/login', [
                'email' => 'admin@sms.local',
                'password' => 'Password@123',
                'device_name' => 'desktop',
            ])->assertOk()->json('data.token');

        $mobileToken = $this->withHeaders(['X-Client-Platform' => 'mobile-android'])
            ->postJson('/api/v1/auth/login', [
                'email' => 'admin@sms.local',
                'password' => 'Password@123',
                'device_name' => 'mobile-android',
            ])->assertOk()->json('data.token');

        $class = SchoolClass::query()->where('code', 'G1')->firstOrFail();

        // 1. Register student from Web
        $created = $this->withToken($webToken)
            ->postJson('/api/v1/students', [
                'first_name' => 'Lydia',
                'last_name' => 'Ssemakula',
                'gender' => 'female',
                'date_of_birth' => '2014-11-05',
                'current_class_id' => $class->id,
            ])->assertStatus(201);

        $studentId = $created->json('data.id');
        $admissionNumber = $created->json('data.admission_number');

        // 2. Immediately visible on Desktop
        $this->withToken($desktopToken)
            ->getJson("/api/v1/students/{$studentId}")
            ->assertOk()
            ->assertJsonPath('data.admission_number', $admissionNumber)
            ->assertJsonPath('data.full_name', 'Lydia Ssemakula');

        // 3. Record attendance from Android Mobile
        $this->withToken($mobileToken)
            ->postJson('/api/v1/attendance', [
                'school_class_id' => $class->id,
                'attendance_date' => '2026-10-20',
                'session' => 'full_day',
                'records' => [
                    ['student_id' => $studentId, 'status' => 'present'],
                ],
            ])->assertStatus(201);

        // 4. Attendance immediately visible on Web
        $this->withToken($webToken)
            ->getJson("/api/v1/attendance/student/{$studentId}")
            ->assertOk()
            ->assertJsonPath('data.summary.present', 1);
    }
}
