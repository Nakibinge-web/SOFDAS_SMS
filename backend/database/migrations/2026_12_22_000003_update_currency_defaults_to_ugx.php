<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('fees') && Schema::hasColumn('fees', 'currency')) {
            DB::table('fees')
                ->where('currency', 'USD')
                ->orWhereNull('currency')
                ->orWhere('currency', '')
                ->update(['currency' => 'UGX']);

            if (DB::getDriverName() !== 'sqlite') {
                Schema::table('fees', function (Blueprint $table) {
                    $table->string('currency', 10)->default('UGX')->change();
                });
            }
        }

        if (Schema::hasTable('employees') && Schema::hasColumn('employees', 'salary_currency')) {
            DB::table('employees')
                ->where('salary_currency', 'USD')
                ->orWhereNull('salary_currency')
                ->orWhere('salary_currency', '')
                ->update(['salary_currency' => 'UGX']);

            if (DB::getDriverName() !== 'sqlite') {
                Schema::table('employees', function (Blueprint $table) {
                    $table->string('salary_currency', 10)->default('UGX')->change();
                });
            }
        }
    }

    public function down(): void
    {
        // Keep UGX as the canonical school currency.
    }
};
