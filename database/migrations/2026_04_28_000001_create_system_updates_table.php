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
        Schema::create('system_updates', function (Blueprint $table) {
            $table->id();
            $table->string('current_version');
            $table->string('target_version');
            $table->enum('type', ['manual', 'auto']);
            $table->enum('status', ['pending', 'success', 'failed'])->default('pending');
            $table->string('backup_status')->default('none')->index();
            $table->text('backup_path')->nullable();
            $table->string('rollback_status')->default('none')->index();
            $table->text('rollback_message')->nullable();
            $table->timestamp('rolled_back_at')->nullable();
            $table->text('message')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->index(['status', 'created_at'], 'system_updates_status_created_at_index');
            $table->index(['type', 'created_at'], 'system_updates_type_created_at_index');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('system_updates');
    }
};
