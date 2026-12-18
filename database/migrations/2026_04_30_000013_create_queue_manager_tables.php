<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('queue_global_settings', function (Blueprint $table) {
            $table->id();
            $table->boolean('is_enabled')->default(true);
            $table->string('default_connection')->default('database')->index();
            $table->string('default_queue')->default('default')->index();
            $table->boolean('async_enabled')->default(true);
            $table->string('worker_method', 20)->default('scheduler');
            $table->unsignedSmallInteger('default_tries')->default(3);
            $table->unsignedInteger('default_timeout')->default(120);
            $table->unsignedInteger('default_delay_seconds')->default(0);
            $table->unsignedSmallInteger('failed_job_retention_days')->default(14);
            $table->unsignedSmallInteger('job_log_retention_days')->default(30);
            $table->boolean('health_check_enabled')->default(true);
            $table->boolean('notify_admin_on_failure')->default(true);
            $table->boolean('maintenance_mode')->default(false);
            $table->json('priority_order')->nullable();
            $table->json('notification_settings')->nullable();
            $table->timestamps();
        });

        Schema::create('queue_feature_settings', function (Blueprint $table) {
            $table->id();
            $table->string('feature_key')->unique();
            $table->string('feature_name');
            $table->string('job_class')->nullable()->index();
            $table->boolean('is_enabled')->default(true)->index();
            $table->boolean('run_async')->default(true);
            $table->string('queue_connection')->nullable()->index();
            $table->string('queue_name')->default('default')->index();
            $table->string('priority')->default('default')->index();
            $table->unsignedSmallInteger('tries')->nullable();
            $table->unsignedInteger('timeout')->nullable();
            $table->unsignedInteger('delay_seconds')->default(0);
            $table->unsignedSmallInteger('max_exceptions')->nullable();
            $table->unsignedInteger('backoff_seconds')->nullable();
            $table->text('notes')->nullable();
            $table->string('module_slug')->nullable()->index();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('queue_job_logs', function (Blueprint $table) {
            $table->id();
            $table->string('job_uuid')->nullable()->index();
            $table->string('job_name')->nullable()->index();
            $table->string('feature_key')->nullable()->index();
            $table->string('queue_connection')->nullable()->index();
            $table->string('queue_name')->nullable()->index();
            $table->string('status')->index();
            $table->unsignedSmallInteger('attempts')->default(0);
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->unsignedInteger('runtime_ms')->nullable();
            $table->text('error_message')->nullable();
            $table->json('payload_summary')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('queue_worker_heartbeats', function (Blueprint $table) {
            $table->id();
            $table->string('worker_name')->index();
            $table->string('server_name')->nullable()->index();
            $table->string('queue_connection')->nullable()->index();
            $table->json('queues')->nullable();
            $table->timestamp('last_seen_at')->nullable()->index();
            $table->string('status')->default('online')->index();
            $table->unsignedInteger('memory_usage')->nullable();
            $table->string('php_version')->nullable();
            $table->string('app_version')->nullable();
            $table->timestamps();
        });

        Schema::create('queue_server_action_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action')->index();
            $table->string('status')->index();
            $table->text('command')->nullable();
            $table->longText('output')->nullable();
            $table->string('ip_address')->nullable();
            $table->timestamps();
        });

        Schema::create('queue_schedule_settings', function (Blueprint $table) {
            $table->id();
            $table->string('command_name')->unique();
            $table->boolean('is_enabled')->default(false)->index();
            $table->string('frequency')->default('daily')->index();
            $table->string('cron_expression')->nullable();
            $table->string('timezone')->default('UTC');
            $table->boolean('run_on_queue')->default(false);
            $table->string('queue_name')->nullable()->index();
            $table->json('parameters')->nullable();
            $table->timestamp('last_run_at')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('queue_provider_settings', function (Blueprint $table) {
            $table->id();
            $table->string('provider')->unique();
            $table->boolean('is_enabled')->default(false)->index();
            $table->json('settings')->nullable();
            $table->json('encrypted_settings')->nullable();
            $table->timestamp('last_tested_at')->nullable();
            $table->string('last_test_status')->nullable();
            $table->text('last_test_message')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('queue_provider_settings');
        Schema::dropIfExists('queue_schedule_settings');
        Schema::dropIfExists('queue_server_action_logs');
        Schema::dropIfExists('queue_worker_heartbeats');
        Schema::dropIfExists('queue_job_logs');
        Schema::dropIfExists('queue_feature_settings');
        Schema::dropIfExists('queue_global_settings');
    }
};
