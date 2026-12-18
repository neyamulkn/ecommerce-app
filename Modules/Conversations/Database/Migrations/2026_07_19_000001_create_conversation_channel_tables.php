<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('conversation_teams', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('description')->nullable();
            $table->foreignId('manager_id')->nullable()->constrained('users')->nullOnDelete();
            $table->boolean('is_active')->default(true)->index();
            $table->timestamps();
        });

        Schema::create('conversation_team_members', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('team_id')->constrained('conversation_teams')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('assignment_status', 20)->default('available')->index();
            $table->timestamps();

            $table->unique(['team_id', 'user_id']);
        });

        Schema::create('channel_contacts', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('inbox_contact_id')->nullable()->constrained('inbox_contacts')->nullOnDelete();
            $table->foreignId('account_id')->constrained('communication_accounts')->cascadeOnDelete();
            $table->string('channel')->default('whatsapp')->index();
            $table->string('external_id')->index();
            $table->string('phone')->nullable()->index();
            $table->string('name')->nullable();
            $table->string('display_name')->nullable();
            $table->string('username')->nullable();
            $table->string('email')->nullable();
            $table->foreignId('linked_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('crm_customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->unsignedBigInteger('crm_lead_id')->nullable()->index();
            $table->string('avatar_url')->nullable();
            $table->timestamp('profile_synced_at')->nullable();
            $table->boolean('is_blocked')->default(false)->index();
            $table->timestamp('last_message_at')->nullable()->index();
            $table->text('notes')->nullable();
            $table->json('labels')->nullable();
            $table->timestamps();

            $table->unique(['account_id', 'external_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('channel_contacts');
        Schema::dropIfExists('conversation_team_members');
        Schema::dropIfExists('conversation_teams');
    }
};
