<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('task_management_reminders', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('task_id')->constrained('task_management_tasks')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('remind_at')->index();
            $table->string('channel')->nullable()->default('database');
            $table->timestamp('sent_at')->nullable();
            $table->string('status')->default('pending')->index();
            $table->text('description')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['remind_at', 'sent_at', 'status'], 'tm_reminders_due_idx');
            $table->index(['task_id', 'remind_at'], 'tm_reminders_task_remind_idx');
            $table->index(['user_id', 'status'], 'tm_reminders_user_status_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('task_management_reminders');
    }
};
