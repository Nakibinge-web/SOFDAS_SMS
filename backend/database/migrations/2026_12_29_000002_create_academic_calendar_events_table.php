<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('academic_calendar_events')) {
            Schema::create('academic_calendar_events', function (Blueprint $table) {
                $table->id();
                $table->foreignId('academic_year_id')->nullable()->constrained('academic_years')->nullOnDelete();
                $table->foreignId('academic_term_id')->nullable()->constrained('academic_terms')->nullOnDelete();
                $table->string('title', 160);
                $table->text('description')->nullable();
                $table->date('event_date')->index();
                $table->date('end_date')->nullable()->index();
                $table->time('start_time')->nullable();
                $table->time('end_time')->nullable();
                $table->boolean('is_all_day')->default(true);
                $table->string('event_type', 40)->default('special_event')->index(); // special_event, holiday, examination, academic, sports, meeting, deadline
                $table->string('color', 20)->default('blue'); // blue, emerald, amber, rose, indigo, violet, slate
                $table->string('location', 120)->nullable();
                $table->string('audience', 30)->default('all')->index(); // all, students, teachers, staff, parents
                $table->boolean('is_school_closed')->default(false);
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->index(['event_date', 'end_date'], 'cal_events_date_range_idx');
                $table->index(['academic_year_id', 'academic_term_id'], 'cal_events_year_term_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('academic_calendar_events');
    }
};
