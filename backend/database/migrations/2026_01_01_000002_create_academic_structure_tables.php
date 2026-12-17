<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 5. CLASS (one-to-many with streams)
        Schema::create('classes', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80);
            $table->string('code', 30)->unique();
            $table->unsignedSmallInteger('level')->default(1)->index();
            $table->unsignedInteger('capacity')->nullable();
            $table->text('description')->nullable();
            $table->string('status', 20)->default('active')->index(); // active, inactive
            $table->timestamps();
        });

        // 6. STREAMS (belongs to a class; one-to-many with students)
        Schema::create('streams', function (Blueprint $table) {
            $table->id();
            $table->foreignId('class_id')->constrained('classes')->cascadeOnDelete();
            $table->string('name', 50);
            $table->string('code', 30)->nullable()->unique();
            $table->unsignedInteger('capacity')->nullable();
            $table->string('room', 50)->nullable();
            $table->string('status', 20)->default('active')->index(); // active, inactive
            $table->timestamps();

            $table->unique(['class_id', 'name'], 'streams_class_name_unique');
        });

        // 4. SUBJECTS
        Schema::create('subjects', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100);
            $table->string('code', 30)->unique();
            $table->string('department', 80)->nullable()->index();
            $table->text('description')->nullable();
            $table->boolean('is_compulsory')->default(true);
            $table->decimal('pass_mark', 5, 2)->default(50.00);
            $table->string('status', 20)->default('active')->index(); // active, inactive
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('subjects');
        Schema::dropIfExists('streams');
        Schema::dropIfExists('classes');
    }
};
