<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('task_management_comments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('task_id')->constrained('task_management_tasks')->cascadeOnDelete();
            $table->foreignId('parent_id')->nullable()->constrained('task_management_comments')->cascadeOnDelete();
            $table->foreignId('staff_id')->nullable()->constrained('users')->nullOnDelete();
            $table->longText('body')->nullable();
            $table->boolean('is_pinned')->default(false)->index();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['task_id', 'parent_id', 'is_pinned', 'created_at'], 'tm_comments_task_parent_pinned_created_idx');
            $table->index(['staff_id', 'created_at'], 'tm_comments_staff_created_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('task_management_comments');
    }
};
