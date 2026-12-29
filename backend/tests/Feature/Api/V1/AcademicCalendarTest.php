<?php

namespace Tests\Feature\Api\V1;

use App\Models\AcademicCalendarEvent;
use App\Models\User;
use Database\Seeders\DemoDataSeeder;
use Database\Seeders\RolePermissionSeeder;
use Database\Seeders\SchoolCatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AcademicCalendarTest extends TestCase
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

    public function test_admin_can_add_view_edit_and_delete_special_events_and_view_monthly_grid_by_date(): void
    {
        $this->actingAsAdmin();

        // 1. Add a single-day special event
        $createRes = $this->postJson('/api/v1/academic-calendar', [
            'title' => "Parents' Visitation Day",
            'description' => 'Parents meet class teachers and review midterm progress.',
            'event_date' => '2027-02-14',
            'is_all_day' => false,
            'start_time' => '09:00',
            'end_time' => '14:00',
            'event_type' => 'special_event',
            'color' => 'emerald',
            'location' => 'Main School Hall',
            'audience' => 'parents',
            'is_school_closed' => false,
        ]);

        $createRes->assertCreated()
            ->assertJsonPath('data.title', "Parents' Visitation Day")
            ->assertJsonPath('data.event_date', '2027-02-14')
            ->assertJsonPath('data.event_type', 'special_event')
            ->assertJsonPath('data.is_multi_day', false);

        $eventId = (int) $createRes->json('data.id');

        // 2. Add a multi-day event spanning Feb 18 - Feb 20
        $this->postJson('/api/v1/academic-calendar', [
            'title' => 'Inter-House Sports Week',
            'event_date' => '2027-02-18',
            'end_date' => '2027-02-20',
            'is_all_day' => true,
            'event_type' => 'sports',
            'color' => 'amber',
            'location' => 'School Pitch',
            'audience' => 'students',
        ])->assertCreated()
            ->assertJsonPath('data.is_multi_day', true);

        // 3. Monthly calendar groups events by each day of the month (including expanded multi-day spans)
        $monthRes = $this->getJson('/api/v1/academic-calendar?year=2027&month=2')
            ->assertOk()
            ->assertJsonPath('data.month_name', 'February')
            ->assertJsonPath('data.days_in_month', 28)
            ->assertJsonPath('data.summary.total_events', 2)
            ->assertJsonPath('data.summary.special_events', 1)
            ->assertJsonPath('data.summary.sports', 1);

        $eventsByDate = $monthRes->json('data.events_by_date');
        $this->assertArrayHasKey('2027-02-14', $eventsByDate);
        $this->assertArrayHasKey('2027-02-18', $eventsByDate);
        $this->assertArrayHasKey('2027-02-19', $eventsByDate);
        $this->assertArrayHasKey('2027-02-20', $eventsByDate);

        // 4. View single event
        $this->getJson("/api/v1/academic-calendar/{$eventId}")
            ->assertOk()
            ->assertJsonPath('data.location', 'Main School Hall');

        // 5. Edit special event
        $this->putJson("/api/v1/academic-calendar/{$eventId}", [
            'title' => 'Annual Parents & Guardians Visitation Day',
            'event_date' => '2027-02-15',
            'location' => 'School Auditorium',
            'color' => 'indigo',
        ])->assertOk()
            ->assertJsonPath('data.title', 'Annual Parents & Guardians Visitation Day')
            ->assertJsonPath('data.event_date', '2027-02-15')
            ->assertJsonPath('data.location', 'School Auditorium');

        // 6. Validation rejects invalid end_date or end_time
        $this->postJson('/api/v1/academic-calendar', [
            'title' => 'Invalid Date Range',
            'event_date' => '2027-02-20',
            'end_date' => '2027-02-18',
            'event_type' => 'special_event',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['end_date']);

        $this->postJson('/api/v1/academic-calendar', [
            'title' => 'Invalid Time Range',
            'event_date' => '2027-02-20',
            'is_all_day' => false,
            'start_time' => '14:00',
            'end_time' => '11:00',
            'event_type' => 'special_event',
        ])->assertStatus(422)
            ->assertJsonValidationErrors(['end_time']);

        // 7. Delete event
        $this->deleteJson("/api/v1/academic-calendar/{$eventId}")
            ->assertOk();
        $this->assertDatabaseMissing('academic_calendar_events', ['id' => $eventId]);
    }

    public function test_students_and_teachers_can_view_calendar_but_cannot_manage_events(): void
    {
        $existingEvent = AcademicCalendarEvent::query()->firstOrFail();

        foreach (['student@sms.local', 'teacher@sms.local'] as $email) {
            $user = User::query()->where('email', $email)->firstOrFail();
            Sanctum::actingAs($user);

            $this->getJson('/api/v1/academic-calendar')->assertOk();
            $this->getJson('/api/v1/academic-calendar/upcoming')->assertOk();
            $this->getJson("/api/v1/academic-calendar/{$existingEvent->id}")->assertOk();

            $this->postJson('/api/v1/academic-calendar', [
                'title' => 'Unauthorized Event',
                'event_date' => '2027-03-01',
                'event_type' => 'special_event',
            ])->assertStatus(403);

            $this->putJson("/api/v1/academic-calendar/{$existingEvent->id}", [
                'title' => 'Unauthorized Edit',
            ])->assertStatus(403);

            $this->deleteJson("/api/v1/academic-calendar/{$existingEvent->id}")
                ->assertStatus(403);
        }
    }
}
