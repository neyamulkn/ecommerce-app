<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('backups', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->enum('type', ['database', 'files', 'full']);
            $table->string('disk')->default('local');
            $table->text('path')->nullable();
            $table->unsignedBigInteger('size')->default(0);
            $table->enum('status', ['pending', 'running', 'success', 'failed', 'canceled'])->default('pending');
            $table->boolean('cancel_requested')->default(false);
            $table->unsignedTinyInteger('progress_percent')->default(0);
            $table->string('current_step')->nullable();
            $table->unsignedInteger('processed_files')->default(0);
            $table->unsignedInteger('total_files')->default(0);
            $table->text('note')->nullable();
            $table->text('error_message')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->timestamp('canceled_at')->nullable();
            $table->softDeletes();
            $table->json('restore_metadata')->nullable();
            $table->timestamps();

            $table->index(['type', 'status']);
            $table->index(['status', 'created_at']);
            $table->index(['disk', 'status', 'created_at'], 'backups_disk_status_created_at_index');
            $table->index(['status', 'cancel_requested', 'updated_at'], 'backups_status_cancel_updated_index');
            $table->index('created_by');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('backups');
    }
};
