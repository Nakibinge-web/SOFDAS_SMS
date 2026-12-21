<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('academic_years')) {
            Schema::create('academic_years', function (Blueprint $table) {
                $table->id();
                $table->string('name', 50)->unique();
                $table->date('start_date');
                $table->date('end_date');
                $table->boolean('is_current')->default(false)->index();
                $table->string('status', 20)->default('active')->index(); // active, completed, archived
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('academic_terms')) {
            Schema::create('academic_terms', function (Blueprint $table) {
                $table->id();
                $table->foreignId('academic_year_id')->constrained('academic_years')->cascadeOnDelete();
                $table->unsignedTinyInteger('term_number'); // 1 = First Term, 2 = Second Term, 3 = Third Term
                $table->string('name', 40); // First Term, Second Term, Third Term
                $table->date('start_date');
                $table->date('end_date');
                $table->boolean('is_current')->default(false)->index();
                $table->timestamps();

                $table->unique(['academic_year_id', 'term_number'], 'academic_terms_year_number_unique');
                $table->unique(['academic_year_id', 'name'], 'academic_terms_year_name_unique');
            });
        }

        if (Schema::hasTable('students') && ! Schema::hasColumn('students', 'academic_year_id')) {
            Schema::table('students', function (Blueprint $table) {
                $table->foreignId('academic_year_id')
                    ->nullable()
                    ->after('stream_id')
                    ->constrained('academic_years')
                    ->nullOnDelete();
            });
        }

        if (! Schema::hasTable('grading_scales')) {
            Schema::create('grading_scales', function (Blueprint $table) {
                $table->id();
                $table->string('name', 100)->unique();
                $table->boolean('is_default')->default(false)->index();
                $table->text('description')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('grading_scale_bands')) {
            Schema::create('grading_scale_bands', function (Blueprint $table) {
                $table->id();
                $table->foreignId('grading_scale_id')->constrained('grading_scales')->cascadeOnDelete();
                $table->string('grade', 10);
                $table->decimal('min_score', 5, 2);
                $table->decimal('max_score', 5, 2);
                $table->decimal('points', 5, 2)->nullable();
                $table->string('remark', 100)->nullable();
                $table->timestamps();

                $table->unique(['grading_scale_id', 'grade'], 'grading_scale_bands_scale_grade_unique');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('grading_scale_bands');
        Schema::dropIfExists('grading_scales');

        if (Schema::hasTable('students') && Schema::hasColumn('students', 'academic_year_id')) {
            Schema::table('students', function (Blueprint $table) {
                $table->dropConstrainedForeignId('academic_year_id');
            });
        }

        Schema::dropIfExists('academic_terms');
        Schema::dropIfExists('academic_years');
    }
};
