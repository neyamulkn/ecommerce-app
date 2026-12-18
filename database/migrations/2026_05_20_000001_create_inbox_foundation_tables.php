<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inbox_contacts', function (Blueprint $table): void {
            $table->id();
            $table->string('workspace_key', 64)->default('default');
            $table->string('name')->nullable();
            $table->string('email')->nullable();
            $table->string('phone', 40)->nullable();
            $table->string('avatar_url', 2048)->nullable();
            $table->string('locale', 12)->nullable();
            $table->string('timezone', 64)->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->index(['workspace_key', 'email'], 'inbox_contacts_workspace_email_idx');
            $table->index(['workspace_key', 'phone'], 'inbox_contacts_workspace_phone_idx');
            $table->index(['workspace_key', 'name'], 'inbox_contacts_workspace_name_idx');
        });

        Schema::create('inbox_contact_identities', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('inbox_contact_id')->constrained('inbox_contacts')->cascadeOnDelete();
            $table->string('workspace_key', 64)->default('default');
            $table->string('provider_key', 80)->default('core');
            $table->string('identity_type', 30);
            $table->string('identity_value', 191);
            $table->timestamp('verified_at')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->unique(
                ['workspace_key', 'provider_key', 'identity_type', 'identity_value'],
                'inbox_contact_identity_unique',
            );
            $table->index(['inbox_contact_id', 'id'], 'inbox_contact_identity_contact_idx');
        });

        Schema::create('inbox_items', function (Blueprint $table): void {
            $table->id();
            $table->string('workspace_key', 64)->default('default');
            $table->foreignId('contact_id')->nullable()->constrained('inbox_contacts')->nullOnDelete();
            $table->string('item_type', 40)->default('enquiry');
            $table->string('subject');
            $table->string('status', 40)->default('open');
            $table->string('priority', 20)->default('normal');
            $table->text('last_message_preview')->nullable();
            $table->unsignedInteger('unread_count')->default(0);
            $table->unsignedBigInteger('last_message_id')->nullable();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('opened_at')->nullable();
            $table->timestamp('last_activity_at')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['workspace_key', 'status', 'last_activity_at', 'id'], 'inbox_items_status_activity_idx');
            $table->index(['workspace_key', 'item_type', 'last_activity_at', 'id'], 'inbox_items_type_activity_idx');
            $table->index(['workspace_key', 'assigned_to', 'last_activity_at'], 'inbox_items_assignee_activity_idx');
            $table->index(['workspace_key', 'contact_id', 'last_activity_at'], 'inbox_items_contact_activity_idx');
            if (DB::getDriverName() === 'mysql') {
                $table->fullText(['subject', 'last_message_preview'], 'inbox_items_search_fulltext');
            }
        });

        Schema::create('inbox_item_sources', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('inbox_item_id')->constrained('inbox_items')->cascadeOnDelete();
            $table->string('workspace_key', 64)->default('default');
            $table->string('provider_key', 80);
            $table->string('source_type', 80);
            $table->string('source_id', 191);
            $table->string('channel', 40)->nullable();
            $table->string('external_id', 191)->nullable();
            $table->boolean('is_primary')->default(false);
            $table->boolean('can_reply')->default(true);
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->unique(['workspace_key', 'provider_key', 'source_type', 'source_id'], 'inbox_sources_origin_unique');
            $table->index(['inbox_item_id', 'is_primary'], 'inbox_sources_item_primary_idx');
            $table->index(['workspace_key', 'provider_key', 'channel'], 'inbox_sources_provider_channel_idx');
        });

        Schema::create('inbox_messages', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('inbox_item_id')->constrained('inbox_items')->cascadeOnDelete();
            $table->foreignId('inbox_item_source_id')->nullable()->constrained('inbox_item_sources')->nullOnDelete();
            $table->foreignId('reply_to_id')->nullable()->constrained('inbox_messages')->nullOnDelete();
            $table->string('workspace_key', 64)->default('default');
            $table->string('direction', 20);
            $table->string('visibility', 20)->default('public');
            $table->string('sender_type', 20);
            $table->unsignedBigInteger('sender_id')->nullable();
            $table->string('sender_name')->nullable();
            $table->string('message_type', 30)->default('text');
            $table->text('body')->nullable();
            $table->string('status', 30)->default('received');
            $table->string('external_message_id', 191)->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('delivered_at')->nullable();
            $table->timestamp('seen_at')->nullable();
            $table->timestamp('failed_at')->nullable();
            $table->timestamp('edited_at')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['inbox_item_id', 'id'], 'inbox_messages_item_cursor_idx');
            $table->index(['workspace_key', 'status', 'created_at'], 'inbox_messages_delivery_queue_idx');
            $table->unique(['inbox_item_source_id', 'external_message_id'], 'inbox_messages_external_unique');
        });

        Schema::create('inbox_message_attachments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('inbox_message_id')->constrained('inbox_messages')->cascadeOnDelete();
            $table->string('provider_key', 80);
            $table->string('external_id', 191);
            $table->string('kind', 30)->default('file');
            $table->string('name');
            $table->string('mime_type', 150)->nullable();
            $table->unsignedBigInteger('size')->nullable();
            $table->text('url')->nullable();
            $table->text('preview_url')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->unique(['provider_key', 'external_id'], 'inbox_attachments_provider_external_unique');
            $table->index(['inbox_message_id', 'id'], 'inbox_attachments_message_idx');
        });
        Schema::create('inbox_message_deliveries', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('inbox_message_id')->constrained('inbox_messages')->cascadeOnDelete();
            $table->foreignId('inbox_item_source_id')->nullable()->constrained('inbox_item_sources')->nullOnDelete();
            $table->string('workspace_key', 64)->default('default');
            $table->string('provider_key', 80);
            $table->string('channel', 40)->nullable();
            $table->string('status', 30)->default('queued');
            $table->string('external_id', 191)->nullable();
            $table->unsignedSmallInteger('attempts')->default(0);
            $table->text('error_message')->nullable();
            $table->timestamp('last_attempt_at')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('delivered_at')->nullable();
            $table->timestamp('seen_at')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->index(['workspace_key', 'status', 'created_at'], 'inbox_deliveries_status_queue_idx');
            $table->index(['inbox_message_id', 'provider_key'], 'inbox_deliveries_message_provider_idx');
        });

        Schema::create('inbox_item_assignees', function (Blueprint $table): void {
            $table->foreignId('inbox_item_id')->constrained('inbox_items')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('assigned_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->primary(['inbox_item_id', 'user_id']);
            $table->index(['user_id', 'inbox_item_id'], 'inbox_assignees_user_item_idx');
        });

        Schema::create('inbox_item_reads', function (Blueprint $table): void {
            $table->foreignId('inbox_item_id')->constrained('inbox_items')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('last_read_message_id')->nullable()->constrained('inbox_messages')->nullOnDelete();
            $table->timestamp('read_at');

            $table->primary(['inbox_item_id', 'user_id']);
            $table->index(['user_id', 'read_at'], 'inbox_item_reads_user_time_idx');
            $table->index(['inbox_item_id', 'last_read_message_id'], 'inbox_item_reads_cursor_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inbox_item_reads');
        Schema::dropIfExists('inbox_item_assignees');
        Schema::dropIfExists('inbox_message_deliveries');
        Schema::dropIfExists('inbox_message_attachments');
        Schema::dropIfExists('inbox_messages');
        Schema::dropIfExists('inbox_item_sources');
        Schema::dropIfExists('inbox_items');
        Schema::dropIfExists('inbox_contact_identities');
        Schema::dropIfExists('inbox_contacts');
    }
};
