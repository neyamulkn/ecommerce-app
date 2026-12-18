<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notification_templates', function (Blueprint $table): void {
            $table->id();
            $table->string('workspace_key', 64)->default('default');
            $table->string('key', 150);
            $table->string('module', 80)->nullable();
            $table->string('name', 150);
            $table->text('description')->nullable();
            $table->json('variables')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->unique(['workspace_key', 'key'], 'notification_templates_workspace_key_unique');
            $table->index(['workspace_key', 'module', 'is_active'], 'notification_templates_module_index');
        });

        Schema::create('notification_template_variants', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('notification_template_id')->constrained()->cascadeOnDelete();
            $table->string('workspace_key', 64)->default('default');
            $table->string('channel', 30);
            $table->string('subject', 255)->nullable();
            $table->longText('body');
            $table->string('default_subject', 255)->nullable();
            $table->longText('default_body');
            $table->json('settings')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->unique(['notification_template_id', 'channel'], 'notification_template_variants_channel_unique');
            $table->index(['workspace_key', 'channel', 'is_active'], 'notification_template_variants_lookup_index');
        });

        $now = now();
        $templateId = DB::table('notification_templates')->insertGetId([
            'workspace_key' => 'default',
            'key' => 'core.notification',
            'module' => 'core',
            'name' => 'General notification',
            'description' => 'Fallback notification used for short system messages.',
            'variables' => json_encode([
                'title', 'recipient_name', 'message', 'action_url', 'email_header', 'email_footer',
                'site_logo', 'site_name', 'site_url', 'logo_url', 'contact_email', 'contact_phone',
                'office_address', 'current_year',
            ]),
            'is_active' => true,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $subject = '{{title}}';
        $body = '<h1>{{title}}</h1><p>Hello {{recipient_name}},</p><p>{{message}}</p><p><a href="{{action_url}}">View details</a></p>';

        DB::table('notification_template_variants')->insert([
            'notification_template_id' => $templateId,
            'workspace_key' => 'default',
            'channel' => 'email',
            'subject' => $subject,
            'body' => $body,
            'default_subject' => $subject,
            'default_body' => $body,
            'is_active' => true,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('notification_template_variants');
        Schema::dropIfExists('notification_templates');
    }
};
