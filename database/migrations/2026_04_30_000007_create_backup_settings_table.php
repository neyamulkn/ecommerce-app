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
        Schema::create('backup_settings', function (Blueprint $table) {
            $table->id();
            $table->boolean('auto_backup_enabled')->default(false);
            $table->enum('auto_backup_type', ['database', 'files', 'full'])->default('database');
            $table->enum('auto_backup_frequency', ['daily', 'weekly', 'monthly'])->default('daily');
            $table->time('auto_backup_time')->default('02:00:00');
            $table->string('backup_disk')->default('local');
            $table->unsignedInteger('retention_limit')->default(10);
            $table->boolean('auto_delete_old_backups')->default(true);
            $table->boolean('notify_on_success')->default(false);
            $table->boolean('notify_on_failure')->default(true);
            $table->boolean('backup_before_update')->default(true);
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('backup_settings');
    }
};
