<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('conversation_automations', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('trigger')->index();
            $table->json('conditions')->nullable();
            $table->json('actions');
            $table->unsignedInteger('priority')->default(100)->index();
            $table->boolean('is_active')->default(true)->index();
            $table->unsignedBigInteger('run_count')->default(0);
            $table->timestamp('last_run_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('conversation_automation_logs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('automation_id')->nullable()->constrained('conversation_automations')->nullOnDelete();
            $table->foreignId('conversation_id')->nullable()->constrained('conversations')->nullOnDelete();
            $table->foreignId('contact_id')->nullable()->constrained('channel_contacts')->nullOnDelete();
            $table->foreignId('source_message_id')->nullable()->constrained('conversation_messages')->nullOnDelete();
            $table->string('trigger')->index();
            $table->string('status')->index();
            $table->json('actions')->nullable();
            $table->text('error_message')->nullable();
            $table->timestamp('executed_at')->index();
            $table->timestamps();

            $table->index(
                ['automation_id', 'conversation_id', 'source_message_id', 'status'],
                'conversation_automation_execution_guard_idx'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('conversation_automation_logs');
        Schema::dropIfExists('conversation_automations');
    }
};
