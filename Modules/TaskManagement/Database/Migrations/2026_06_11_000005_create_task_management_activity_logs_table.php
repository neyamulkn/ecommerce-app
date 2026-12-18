<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('task_management_activity_logs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('task_id')->constrained('task_management_tasks')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('event')->index();
            $table->string('label');
            $table->json('properties')->nullable();
            $table->timestamps();
            $table->index(['task_id', 'created_at'], 'tm_activity_task_created_idx');
            $table->index(['event', 'created_at'], 'tm_activity_event_created_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('task_management_activity_logs');
    }
};
