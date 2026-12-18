<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('communication_accounts', function (Blueprint $table): void {
            $table->id();
            $table->string('workspace_key', 64)->default('default');
            $table->string('label', 120);
            $table->string('channel', 30)->index();
            $table->string('provider', 60);
            $table->string('external_id', 191)->nullable();
            $table->json('settings')->nullable();
            $table->text('encrypted_credentials')->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->boolean('is_verified')->default(false)->index();
            $table->boolean('is_default_transactional')->default(false)->index();
            $table->boolean('is_default_marketing')->default(false)->index();
            $table->unsignedSmallInteger('priority')->default(100);
            $table->unsignedInteger('hourly_limit')->nullable();
            $table->unsignedInteger('daily_limit')->nullable();
            $table->string('health_status', 20)->default('untested')->index();
            $table->timestamp('last_tested_at')->nullable();
            $table->text('last_error')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(
                ['workspace_key', 'channel', 'provider', 'external_id'],
                'communication_accounts_origin_unique'
            );
            $table->index(
                ['workspace_key', 'channel', 'is_active', 'priority'],
                'communication_accounts_pool_index'
            );
        });

        Schema::create('communication_provider_templates', function (Blueprint $table): void {
            $table->id();
            $table->string('workspace_key', 64)->default('default');
            $table->foreignId('communication_account_id')->nullable();
            $table->foreign('communication_account_id', 'comm_provider_templates_account_fk')
                ->references('id')
                ->on('communication_accounts')
                ->nullOnDelete();
            $table->string('channel', 30)->index();
            $table->string('provider', 60);
            $table->string('name', 191);
            $table->string('category', 60)->nullable();
            $table->string('language', 20)->default('en_US');
            $table->string('parameter_format', 20)->default('named');
            $table->string('status', 30)->default('local')->index();
            $table->text('rejection_reason')->nullable();
            $table->string('external_template_id', 191)->nullable();
            $table->text('body')->nullable();
            $table->json('variables')->nullable();
            $table->json('components')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamp('last_synced_at')->nullable();
            $table->boolean('is_quick_reply')->default(false)->index();
            $table->string('shortcut', 80)->nullable();
            $table->timestamps();

            $table->unique(
                ['workspace_key', 'communication_account_id', 'name', 'language'],
                'communication_provider_templates_identity_unique'
            );
            $table->index(
                ['communication_account_id', 'status'],
                'communication_provider_templates_account_status_idx'
            );
            $table->index(
                ['workspace_key', 'channel', 'status'],
                'communication_provider_templates_channel_status_idx'
            );
        });

        Schema::table('communication_accounts', function (Blueprint $table): void {
            $table->foreignId('default_provider_template_id')->nullable();
            $table->foreign('default_provider_template_id', 'comm_accounts_default_template_fk')
                ->references('id')
                ->on('communication_provider_templates')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('communication_accounts', function (Blueprint $table): void {
            $table->dropForeign('comm_accounts_default_template_fk');
            $table->dropColumn('default_provider_template_id');
        });

        Schema::dropIfExists('communication_provider_templates');
        Schema::dropIfExists('communication_accounts');
    }
};
