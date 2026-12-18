<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('task_management_tasks', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('parent_id')->nullable()->constrained('task_management_tasks')->cascadeOnDelete();
            $table->string('title')->index();
            $table->text('description')->nullable();
            $table->nullableMorphs('related');
            $table->string('priority')->nullable()->index();
            $table->string('status')->default('todo')->index();
            $table->timestamp('start_at')->nullable()->index();
            $table->timestamp('deadline_at')->nullable()->index();
            $table->timestamp('completed_at')->nullable()->index();
            $table->timestamp('remind_at')->nullable()->index();
            $table->timestamp('reminder_sent_at')->nullable();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->json('metadata')->nullable();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
            $table->softDeletes();
            $table->index(['parent_id', 'status', 'deadline_at'], 'tm_tasks_parent_status_deadline_idx');
            $table->index(['assigned_to', 'status', 'deadline_at'], 'tm_tasks_assigned_status_deadline_idx');

            $table->index(['parent_id', 'status', 'sort_order'], 'tm_tasks_parent_status_sort_idx');
            $table->index(['assigned_to', 'deleted_at', 'created_at'], 'tm_tasks_staff_period_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('task_management_tasks');
    }
};
