<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('exams')) {
            Schema::create('exams', function (Blueprint $table) {
                $table->id();
                $table->string('name', 120);
                $table->foreignId('academic_year_id')->constrained('academic_years')->cascadeOnDelete();
                $table->foreignId('academic_term_id')->constrained('academic_terms')->cascadeOnDelete();
                $table->foreignId('grading_scale_id')->constrained('grading_scales')->restrictOnDelete();
                $table->date('start_date');
                $table->date('end_date');
                $table->string('status', 20)->default('scheduled')->index(); // scheduled, ongoing, completed, published
                $table->text('description')->nullable();
                $table->timestamps();

                $table->index(['academic_year_id', 'academic_term_id'], 'exams_year_term_idx');
            });
        }

        if (! Schema::hasTable('exam_results')) {
            Schema::create('exam_results', function (Blueprint $table) {
                $table->id();
                $table->foreignId('examination_id')->constrained('exams')->cascadeOnDelete();
                $table->foreignId('student_id')->constrained('students')->cascadeOnDelete();
                $table->foreignId('school_class_id')->constrained('classes')->cascadeOnDelete();
                $table->foreignId('subject_id')->constrained('subjects')->cascadeOnDelete();
                $table->decimal('marks', 6, 2);
                $table->decimal('max_marks', 6, 2)->default(100.00);
                $table->decimal('percentage', 5, 2);
                $table->string('grade', 10)->index();
                $table->decimal('points', 5, 2)->nullable();
                $table->string('remark', 120)->nullable();
                $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();

                $table->unique(['examination_id', 'student_id', 'subject_id'], 'exam_results_unique_entry');
                $table->index(['examination_id', 'school_class_id', 'subject_id'], 'exam_results_exam_class_subject_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('exam_results');
        Schema::dropIfExists('exams');
    }
};
