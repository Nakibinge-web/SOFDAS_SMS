<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('timetable_days')) {
            Schema::create('timetable_days', function (Blueprint $table) {
                $table->id();
                $table->unsignedTinyInteger('day_of_week')->unique(); // 1=Monday .. 7=Sunday
                $table->string('name', 20);
                $table->string('short_name', 10);
                $table->boolean('is_active')->default(true)->index();
                $table->unsignedTinyInteger('sort_order')->default(1);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('timetable_periods')) {
            Schema::create('timetable_periods', function (Blueprint $table) {
                $table->id();
                $table->string('name', 60);
                $table->time('start_time');
                $table->time('end_time');
                $table->unsignedSmallInteger('sort_order')->default(1)->index();
                $table->boolean('is_break')->default(false);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('timetable_entries')) {
            Schema::create('timetable_entries', function (Blueprint $table) {
                $table->id();
                $table->foreignId('academic_year_id')->constrained('academic_years')->cascadeOnDelete();
                $table->foreignId('academic_term_id')->nullable()->constrained('academic_terms')->nullOnDelete();
                $table->foreignId('school_class_id')->constrained('classes')->cascadeOnDelete();
                $table->foreignId('stream_id')->nullable()->constrained('streams')->nullOnDelete();
                $table->foreignId('subject_id')->constrained('subjects')->cascadeOnDelete();
                $table->foreignId('teacher_id')->constrained('teachers')->cascadeOnDelete();
                $table->foreignId('period_id')->constrained('timetable_periods')->cascadeOnDelete();
                $table->unsignedTinyInteger('day_of_week'); // 1=Monday .. 7=Sunday
                $table->string('room', 50)->nullable();
                $table->string('notes', 255)->nullable();
                $table->timestamps();

                $table->index(['academic_year_id', 'day_of_week', 'period_id'], 'tt_entries_year_day_period_idx');
                $table->index(['school_class_id', 'stream_id', 'day_of_week', 'period_id'], 'tt_entries_class_slot_idx');
                $table->index(['teacher_id', 'day_of_week', 'period_id'], 'tt_entries_teacher_slot_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('timetable_entries');
        Schema::dropIfExists('timetable_periods');
        Schema::dropIfExists('timetable_days');
    }
};
