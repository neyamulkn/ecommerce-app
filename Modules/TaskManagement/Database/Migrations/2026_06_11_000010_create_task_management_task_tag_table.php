<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('task_management_task_tag', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('task_id')->constrained('task_management_tasks')->cascadeOnDelete();
            $table->foreignId('tag_id')->constrained('setting_options')->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['task_id', 'tag_id']);
            $table->index(['tag_id', 'task_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('task_management_task_tag');
    }
};
