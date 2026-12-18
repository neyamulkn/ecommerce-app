<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('task_management_comment_attachments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('comment_id')->constrained('task_management_comments')->cascadeOnDelete();
            $table->foreignId('media_id')->constrained('media')->cascadeOnDelete();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
            $table->unique(['comment_id', 'media_id'], 'tm_comment_attachments_comment_media_unique');
            $table->index(['comment_id', 'sort_order'], 'tm_comment_attachments_comment_sort_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('task_management_comment_attachments');
    }
};
