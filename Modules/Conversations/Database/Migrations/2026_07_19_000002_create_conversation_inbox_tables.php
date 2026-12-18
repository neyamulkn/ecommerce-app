<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('conversations', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('inbox_item_id')->nullable()->unique();
            $table->foreignId('account_id')->constrained('communication_accounts')->cascadeOnDelete();
            $table->string('channel')->default('whatsapp')->index();
            $table->string('thread_owner_app_id')->nullable();
            $table->foreignId('contact_id')->constrained('channel_contacts')->cascadeOnDelete();
            $table->string('status')->default('open')->index();
            $table->string('priority')->default('normal')->index();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('assigned_team_id')->nullable()->constrained('conversation_teams')->nullOnDelete();
            $table->foreignId('assigned_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('assigned_at')->nullable();
            $table->timestamp('last_message_at')->nullable()->index();
            $table->string('last_message_preview')->nullable();
            $table->unsignedInteger('unread_count')->default(0);
            $table->boolean('is_within_24h_window')->default(false);
            $table->timestamp('window_expires_at')->nullable();
            $table->json('labels')->nullable();
            $table->timestamps();

            $table->index(['status', 'assigned_to']);
            $table->index(['account_id', 'status']);
            $table->index(['channel', 'status', 'last_message_at', 'id'], 'conversations_channel_queue_idx');
            $table->index(['assigned_team_id', 'status', 'last_message_at'], 'conversations_team_queue_idx');
            $table->index(['assigned_to', 'created_at'], 'conversations_staff_period_idx');
        });

        Schema::create('conversation_messages', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('inbox_message_id')->nullable()->unique();
            $table->foreignId('conversation_id')->constrained('conversations')->cascadeOnDelete();
            $table->foreignId('reply_to_message_id')->nullable()->constrained('conversation_messages')->nullOnDelete();
            $table->foreignId('account_id')->constrained('communication_accounts')->cascadeOnDelete();
            $table->string('channel')->default('whatsapp')->index();
            $table->string('direction')->index();
            $table->string('external_message_id')->nullable()->unique();
            $table->string('source_comment_id')->nullable()->index();
            $table->string('type')->default('text');
            $table->text('body')->nullable();
            $table->string('reaction', 16)->nullable();
            $table->timestamp('reacted_at')->nullable();
            $table->string('template_name')->nullable();
            $table->json('template_payload')->nullable();
            $table->string('status')->default('pending')->index();
            $table->text('error_message')->nullable();
            $table->foreignId('sent_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('delivered_at')->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamp('failed_at')->nullable();
            $table->json('raw_payload')->nullable();
            $table->timestamps();

            $table->index(['conversation_id', 'created_at']);
            $table->index(['conversation_id', 'id'], 'conversation_messages_cursor_idx');
            $table->index(['channel', 'created_at'], 'conversation_messages_channel_period_idx');
            $table->index(['sent_by', 'direction', 'created_at'], 'conversation_messages_staff_period_idx');
        });

        Schema::create('conversation_message_media', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('inbox_attachment_id')->nullable()->unique()->constrained('inbox_message_attachments')->nullOnDelete();
            $table->foreignId('message_id')->constrained('conversation_messages')->cascadeOnDelete();
            $table->string('meta_media_id')->nullable();
            $table->string('disk')->default('public');
            $table->string('file_path');
            $table->string('file_name')->nullable();
            $table->string('mime_type')->nullable();
            $table->unsignedBigInteger('size')->nullable();
            $table->string('caption')->nullable();
            $table->timestamps();
        });

        Schema::create('conversation_notes', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('conversation_id')->constrained('conversations')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->text('body');
            $table->timestamps();

            $table->index(['conversation_id', 'created_at']);
        });

        Schema::create('conversation_assignment_histories', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('conversation_id')->constrained('conversations')->cascadeOnDelete();
            $table->foreignId('previous_team_id')->nullable()->constrained('conversation_teams')->nullOnDelete();
            $table->foreignId('previous_staff_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('assigned_team_id')->nullable()->constrained('conversation_teams')->nullOnDelete();
            $table->foreignId('assigned_staff_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('assigned_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('source', 30)->index();
            $table->string('strategy', 30)->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->index(['conversation_id', 'created_at'], 'conversation_assignment_history_created_idx');
            $table->index(['assigned_staff_id', 'created_at'], 'conversation_assignment_staff_created_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('conversation_assignment_histories');
        Schema::dropIfExists('conversation_notes');
        Schema::dropIfExists('conversation_message_media');
        Schema::dropIfExists('conversation_messages');
        Schema::dropIfExists('conversations');
    }
};
