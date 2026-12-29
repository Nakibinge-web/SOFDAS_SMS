<?php

use App\Services\BiometricAttendanceService;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('attendance:reset-biometric-midnight', function (BiometricAttendanceService $service) {
    $count = $service->resetExpiredSessions();
    $this->info("Biometric attendance midnight reset completed. Closed {$count} open prior-day session(s).");
})->purpose('Reset open fingerprint check-in sessions at 12:00 AM so next-day scans record as Came In.');

Schedule::command('attendance:reset-biometric-midnight')->dailyAt('00:00');
