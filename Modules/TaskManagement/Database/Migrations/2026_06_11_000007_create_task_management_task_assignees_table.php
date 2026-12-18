<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('task_management_task_assignees', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('task_id')->constrained('task_management_tasks')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('role', 30)->default('assignee')->index(); //collaborator, reviewer, etc.
            $table->foreignId('assigned_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['task_id', 'user_id', 'role'], 'tm_task_assignees_task_user_role_unique');
            $table->index(['task_id', 'role'], 'tm_task_assignees_task_role_idx');
            $table->index(['user_id', 'role'], 'tm_task_assignees_user_role_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('task_management_task_assignees');
    }
};
