<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Notification rules per message: each channel variant an admin can switch on or off, and who a message is for.
 * Existing (email) variants stay on, so nothing that sends today stops.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('notification_template_variants', function (Blueprint $table): void {
            $table->boolean('enabled')->default(true)->after('is_active');
        });

        Schema::table('notification_templates', function (Blueprint $table): void {
            // audience (customer / staff) and how it is sent (automatic / chosen by staff when sending).
            $table->json('meta')->nullable()->after('variables');
        });
    }

    public function down(): void
    {
        Schema::table('notification_template_variants', function (Blueprint $table): void {
            $table->dropColumn('enabled');
        });

        Schema::table('notification_templates', function (Blueprint $table): void {
            $table->dropColumn('meta');
        });
    }
};
