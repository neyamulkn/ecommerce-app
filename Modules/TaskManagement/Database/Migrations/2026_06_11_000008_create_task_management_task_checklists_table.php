<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('task_management_task_checklists', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('task_id')->constrained('task_management_tasks')->cascadeOnDelete();
            $table->string('title');
            $table->boolean('is_completed')->default(false)->index();
            $table->timestamp('completed_at')->nullable()->index();
            $table->foreignId('completed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
            $table->softDeletes();

            $table->index(['task_id', 'sort_order'], 'tm_task_checklists_task_sort_idx');
            $table->index(['task_id', 'is_completed'], 'tm_task_checklists_task_completed_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('task_management_task_checklists');
    }
};
