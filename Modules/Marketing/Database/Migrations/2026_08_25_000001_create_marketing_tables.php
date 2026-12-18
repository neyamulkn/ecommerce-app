<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('marketing_audiences', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->text('description')->nullable();
            $table->json('filters')->nullable();
            $table->unsignedInteger('estimated_count')->default(0);
            $table->boolean('is_active')->default(true)->index();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('marketing_campaigns', function (Blueprint $table): void {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->string('name');
            $table->string('objective', 30)->default('promotion');
            $table->foreignId('audience_id')->nullable()->constrained('marketing_audiences')->nullOnDelete();
            $table->string('status', 20)->default('draft')->index();
            $table->timestamp('scheduled_at')->nullable()->index();
            $table->unsignedInteger('daily_recipient_limit')->nullable();
            $table->unsignedInteger('hourly_recipient_limit')->nullable();
            $table->json('sending_schedule');
            $table->timestamp('started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->unsignedInteger('recipient_count')->default(0);
            $table->unsignedInteger('sent_count')->default(0);
            $table->unsignedInteger('failed_count')->default(0);
            $table->json('tracking')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['status', 'scheduled_at'], 'marketing_campaign_due_idx');
        });

        Schema::create('marketing_campaign_channels', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('campaign_id')->constrained('marketing_campaigns')->cascadeOnDelete();
            $table->string('channel', 20);
            $table->string('subject')->nullable();
            $table->text('content');
            $table->string('template_key')->nullable();
            $table->json('configuration')->nullable();
            $table->boolean('is_enabled')->default(true);
            $table->timestamps();
            $table->unique(['campaign_id', 'channel']);
        });

        Schema::create('marketing_campaign_recipients', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('campaign_id')->constrained('marketing_campaigns')->cascadeOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->string('source_type', 20);
            $table->unsignedBigInteger('source_id');
            $table->uuid('tracking_token')->unique();
            $table->foreignId('notification_id')->nullable()->constrained('notifications')->nullOnDelete();
            $table->string('name')->nullable();
            $table->string('email')->nullable()->index();
            $table->string('phone')->nullable()->index();
            $table->string('whatsapp_number')->nullable();
            $table->string('status', 20)->default('pending')->index();
            $table->timestamp('queued_at')->nullable();
            $table->timestamp('available_at')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('failed_at')->nullable();
            $table->text('error_message')->nullable();
            $table->timestamps();
            $table->unique(['campaign_id', 'source_type', 'source_id'], 'marketing_recipient_source_unique');
            $table->index(['campaign_id', 'status', 'available_at'], 'marketing_recipient_dispatch_idx');
            $table->index(['campaign_id', 'status', 'queued_at'], 'marketing_recipient_usage_idx');
            $table->index(['customer_id', 'status', 'queued_at'], 'marketing_customer_frequency_idx');
            $table->index(['source_type', 'source_id', 'status', 'queued_at'], 'marketing_source_frequency_idx');
        });

        Schema::create('marketing_events', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('campaign_id')->nullable()->constrained('marketing_campaigns')->nullOnDelete();
            $table->foreignId('marketing_recipient_id')->nullable()->constrained('marketing_campaign_recipients')->cascadeOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->string('event_type', 30)->index();
            $table->string('source_type')->nullable();
            $table->unsignedBigInteger('source_id')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamp('occurred_at')->index();
            $table->timestamps();
            $table->index(['source_type', 'source_id']);
            $table->unique(
                ['campaign_id', 'marketing_recipient_id', 'event_type'],
                'marketing_recipient_event_unique',
            );
            $table->index(['campaign_id', 'event_type'], 'marketing_campaign_event_idx');
        });

        Schema::create('marketing_suppressions', function (Blueprint $table): void {
            $table->id();
            $table->string('channel', 20);
            $table->string('contact');
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->string('source_type', 20)->nullable();
            $table->unsignedBigInteger('source_id')->nullable();
            $table->string('reason', 30)->default('unsubscribed');
            $table->timestamp('unsubscribed_at');
            $table->timestamps();
            $table->unique(['channel', 'contact']);
            $table->index(['source_type', 'source_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('marketing_suppressions');
        Schema::dropIfExists('marketing_events');
        Schema::dropIfExists('marketing_campaign_recipients');
        Schema::dropIfExists('marketing_campaign_channels');
        Schema::dropIfExists('marketing_campaigns');
        Schema::dropIfExists('marketing_audiences');
    }
};
