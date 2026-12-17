<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 3. TEACHERS
        Schema::create('teachers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->string('employee_number', 40)->unique();
            $table->string('first_name', 80)->index();
            $table->string('last_name', 80)->index();
            $table->string('gender', 20)->nullable();
            $table->date('date_of_birth')->nullable();
            $table->string('phone', 30)->nullable()->index();
            $table->string('email', 150)->nullable()->index();
            $table->text('address')->nullable();
            $table->string('photo_path')->nullable();
            $table->string('department', 80)->nullable()->index();
            $table->string('specialization', 120)->nullable();
            $table->string('qualification', 150)->nullable();
            $table->string('employment_type', 30)->default('full_time'); // full_time, part_time, contract
            $table->date('hire_date')->nullable();
            $table->decimal('salary', 12, 2)->nullable();
            $table->string('status', 20)->default('active')->index(); // active, on_leave, inactive
            $table->timestamps();
            $table->softDeletes();
        });

        // 2. STUDENTS (many-to-one from streams: streams 1 -> N students)
        Schema::create('students', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->unique()->constrained('users')->nullOnDelete();
            $table->foreignId('stream_id')->nullable()->constrained('streams')->nullOnDelete();
            $table->string('admission_number', 40)->unique();
            $table->string('first_name', 80)->index();
            $table->string('middle_name', 80)->nullable();
            $table->string('last_name', 80)->index();
            $table->string('gender', 20);
            $table->date('date_of_birth');
            $table->string('nationality', 60)->nullable();
            $table->string('email', 150)->nullable()->index();
            $table->string('phone', 30)->nullable();
            $table->text('address')->nullable();
            $table->string('photo_path')->nullable();
            $table->string('guardian_name', 120)->nullable();
            $table->string('guardian_phone', 30)->nullable()->index();
            $table->string('guardian_email', 150)->nullable();
            $table->string('guardian_relationship', 40)->nullable();
            $table->text('medical_notes')->nullable();
            $table->date('enrollment_date');
            $table->string('status', 20)->default('active')->index(); // active, inactive, graduated, transferred, suspended
            $table->timestamps();
            $table->softDeletes();
        });

        // 13. STUDENT_SUBJECT (many-to-many pivot between students and subjects)
        Schema::create('student_subject', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_id')->constrained('students')->cascadeOnDelete();
            $table->foreignId('subject_id')->constrained('subjects')->cascadeOnDelete();
            $table->string('academic_year', 20)->nullable();
            $table->string('term', 30)->nullable();
            $table->date('enrolled_at')->nullable();
            $table->string('status', 20)->default('active')->index(); // active, dropped, completed
            $table->timestamps();

            $table->unique(['student_id', 'subject_id'], 'student_subject_unique');
        });

        // 14. TEACHER_SUBJECT (many-to-many pivot between teachers and subjects)
        Schema::create('teacher_subject', function (Blueprint $table) {
            $table->id();
            $table->foreignId('teacher_id')->constrained('teachers')->cascadeOnDelete();
            $table->foreignId('subject_id')->constrained('subjects')->cascadeOnDelete();
            $table->boolean('is_primary')->default(false);
            $table->date('assigned_at')->nullable();
            $table->string('status', 20)->default('active')->index(); // active, inactive
            $table->timestamps();

            $table->unique(['teacher_id', 'subject_id'], 'teacher_subject_unique');
        });

        // 15. TEACHER_STREAM (many-to-many pivot between teachers and streams)
        Schema::create('teacher_stream', function (Blueprint $table) {
            $table->id();
            $table->foreignId('teacher_id')->constrained('teachers')->cascadeOnDelete();
            $table->foreignId('stream_id')->constrained('streams')->cascadeOnDelete();
            $table->boolean('is_class_teacher')->default(false)->index();
            $table->string('academic_year', 20)->nullable();
            $table->date('assigned_at')->nullable();
            $table->string('status', 20)->default('active')->index(); // active, inactive
            $table->timestamps();

            $table->unique(['teacher_id', 'stream_id'], 'teacher_stream_unique');
            $table->index(['stream_id', 'is_class_teacher'], 'teacher_stream_class_teacher_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('teacher_stream');
        Schema::dropIfExists('teacher_subject');
        Schema::dropIfExists('student_subject');
        Schema::dropIfExists('students');
        Schema::dropIfExists('teachers');
    }
};
