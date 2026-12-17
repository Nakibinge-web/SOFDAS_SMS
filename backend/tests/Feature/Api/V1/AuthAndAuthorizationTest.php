<?php

namespace Tests\Feature\Api\V1;

use App\Models\Guardian;
use App\Models\Role;
use App\Models\Student;
use App\Models\User;
use Database\Seeders\DemoDataSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthAndAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
        $this->seed(DemoDataSeeder::class);
    }

    public function test_health_endpoint_returns_ok(): void
    {
        $response = $this->getJson('/api/v1/health');

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.status', 'ok')
            ->assertJsonPath('data.api_version', 'v1');
    }

    public function test_user_can_login_across_web_desktop_and_mobile_platforms_and_logout(): void
    {
        foreach (['web', 'desktop', 'mobile-android'] as $platform) {
            $login = $this->withHeaders(['X-Client-Platform' => $platform])
                ->postJson('/api/v1/auth/login', [
                    'email' => 'admin@sms.local',
                    'password' => 'Password@123',
                    'device_name' => $platform,
                ]);

            $login->assertOk()
                ->assertJsonPath('success', true)
                ->assertJsonStructure(['data' => ['token', 'token_type', 'user' => ['id', 'email', 'roles', 'permissions']]]);

            $token = $login->json('data.token');

            $this->withToken($token)
                ->getJson('/api/v1/auth/me')
                ->assertOk()
                ->assertJsonPath('data.email', 'admin@sms.local');

            $this->withToken($token)
                ->postJson('/api/v1/auth/logout')
                ->assertOk();
        }
    }

    public function test_forgot_and_reset_password_flow(): void
    {
        $forgot = $this->postJson('/api/v1/auth/forgot-password', [
            'email' => 'teacher@sms.local',
        ]);

        $forgot->assertOk()->assertJsonPath('success', true);
        $resetToken = $forgot->json('data.debug_reset_token');
        $this->assertNotEmpty($resetToken);

        $this->postJson('/api/v1/auth/reset-password', [
            'email' => 'teacher@sms.local',
            'token' => $resetToken,
            'password' => 'NewSecure@2026',
            'password_confirmation' => 'NewSecure@2026',
        ])->assertOk();

        $this->postJson('/api/v1/auth/login', [
            'email' => 'teacher@sms.local',
            'password' => 'NewSecure@2026',
        ])->assertOk();
    }

    public function test_profile_update_and_change_password(): void
    {
        $user = User::query()->where('email', 'teacher@sms.local')->firstOrFail();

        $this->actingAs($user, 'sanctum')
            ->putJson('/api/v1/auth/profile', [
                'name' => 'David Kato Updated',
                'phone' => '+1555999888',
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'David Kato Updated');

        $this->actingAs($user, 'sanctum')
            ->putJson('/api/v1/auth/change-password', [
                'current_password' => 'Password@123',
                'password' => 'UpdatedPass@123',
                'password_confirmation' => 'UpdatedPass@123',
            ])
            ->assertOk();

        $this->postJson('/api/v1/auth/login', [
            'email' => 'teacher@sms.local',
            'password' => 'UpdatedPass@123',
        ])->assertOk();
    }

    public function test_deactivated_user_is_blocked(): void
    {
        $user = User::query()->where('email', 'teacher@sms.local')->firstOrFail();
        $user->update(['status' => 'inactive']);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'teacher@sms.local',
            'password' => 'Password@123',
        ])->assertStatus(422);

        $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/auth/me')
            ->assertStatus(403);
    }

    public function test_rbac_blocks_unauthorized_roles_and_scopes_student_and_parent_records(): void
    {
        $studentUser = User::query()->where('email', 'student@sms.local')->firstOrFail();
        $parentUser = User::query()->where('email', 'parent@sms.local')->firstOrFail();
        $teacherUser = User::query()->where('email', 'teacher@sms.local')->firstOrFail();

        $ownStudent = Student::query()->where('admission_number', 'SMS-2026-0001')->firstOrFail();
        $otherStudent = Student::query()->where('admission_number', 'SMS-2026-0003')->firstOrFail();

        // Student cannot register new students or manage fees
        $this->actingAs($studentUser, 'sanctum')
            ->postJson('/api/v1/students', ['first_name' => 'Test'])
            ->assertStatus(403);

        // Student can view self, CANNOT view unrelated student
        $this->actingAs($studentUser, 'sanctum')
            ->getJson("/api/v1/students/{$ownStudent->id}")
            ->assertOk();

        $this->actingAs($studentUser, 'sanctum')
            ->getJson("/api/v1/students/{$otherStudent->id}")
            ->assertStatus(403);

        // Parent can view linked children, CANNOT view unrelated student
        $this->actingAs($parentUser, 'sanctum')
            ->getJson("/api/v1/students/{$ownStudent->id}")
            ->assertOk();

        $this->actingAs($parentUser, 'sanctum')
            ->getJson("/api/v1/students/{$otherStudent->id}")
            ->assertStatus(403);

        // Teacher cannot create fee structures or manage users
        $this->actingAs($teacherUser, 'sanctum')
            ->postJson('/api/v1/fees/structures', ['name' => 'Unauthorized'])
            ->assertStatus(403);

        $this->actingAs($teacherUser, 'sanctum')
            ->getJson('/api/v1/users')
            ->assertStatus(403);
    }
}
