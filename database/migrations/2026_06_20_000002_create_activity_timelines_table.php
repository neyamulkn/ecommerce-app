<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('activity_timelines', function (Blueprint $table): void {
            $table->id();
            $table->string('module_key', 80);
            $table->nullableMorphs('subject');
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('actor_type', 30)->default('system');
            $table->string('actor_name')->nullable();
            $table->string('actor_role')->nullable();
            $table->uuid('request_id')->nullable();
            $table->string('severity', 20)->default('info');
            $table->boolean('is_audit_event')->default(true);
            $table->unsignedBigInteger('applicant_id')->nullable();
            $table->string('group', 80)->default('general');
            $table->string('type', 100)->default('event');
            $table->string('key', 120)->nullable();
            $table->string('event_key', 160);
            $table->string('title');
            $table->text('description')->nullable();
            $table->json('data')->nullable();
            $table->json('old_values')->nullable();
            $table->json('new_values')->nullable();
            $table->string('icon')->nullable();
            $table->string('color', 40)->nullable();
            $table->string('visibility', 30)->default('internal');
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->timestamps();

            $table->index(['module_key', 'event_key'], 'activity_timeline_module_event_idx');
            $table->index(['module_key', 'group', 'created_at'], 'activity_timeline_module_group_idx');
            $table->index(['module_key', 'key', 'created_at'], 'activity_timeline_module_key_idx');
            $table->index(['module_key', 'applicant_id', 'created_at'], 'activity_timeline_applicant_idx');
            $table->index(['visibility', 'created_at'], 'activity_timeline_visibility_idx');
            $table->index(['type', 'created_at'], 'activity_timeline_type_created_idx');
            $table->index(['user_id', 'created_at'], 'activity_timeline_user_created_idx');
            $table->index(['is_audit_event', 'created_at'], 'activity_timeline_audit_created_idx');
            $table->index(['severity', 'created_at'], 'activity_timeline_severity_created_idx');
            $table->index('request_id', 'activity_timeline_request_idx');
            $table->index('created_at', 'activity_timelines_created_at_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('activity_timelines');
    }
};
