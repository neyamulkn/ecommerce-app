<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('hrm_shifts', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->time('start_time');
            $table->time('end_time');
            $table->boolean('is_active')->default(true)->index();
            $table->unsignedInteger('grace_minutes')->nullable()->default(null);
            $table->unsignedInteger('break_minutes')->default(60);
            $table->json('weekend_days')->nullable();
            $table->boolean('overtime_eligible')->default(true);
            $table->unsignedSmallInteger('half_day_threshold_minutes')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('hrm_shifts');
    }
};
