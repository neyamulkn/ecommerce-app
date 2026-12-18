<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('task_management_task_watchers', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('task_id')->constrained('task_management_tasks')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('added_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('watched_at')->nullable()->index();
            $table->timestamp('seen_at')->nullable()->index();
            $table->timestamp('last_seen_at')->nullable()->index();
            $table->timestamp('muted_at')->nullable()->index();
            $table->string('notify_level', 30)->default('important')->index();
            $table->timestamps();

            $table->unique(['task_id', 'user_id'], 'tm_task_watchers_task_user_unique');
            $table->index(['user_id', 'muted_at'], 'tm_task_watchers_user_muted_idx');
            $table->index(['task_id', 'notify_level'], 'tm_task_watchers_task_notify_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('task_management_task_watchers');
    }
};
