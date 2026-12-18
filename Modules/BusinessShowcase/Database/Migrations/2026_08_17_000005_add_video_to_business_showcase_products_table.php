<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('business_showcase_products', function (Blueprint $table): void {
            $table->string('video_type', 20)->nullable()->after('thumbnail');
            $table->string('video_url', 2048)->nullable()->after('video_type');
        });
    }

    public function down(): void
    {
        Schema::table('business_showcase_products', function (Blueprint $table): void {
            $table->dropColumn(['video_type', 'video_url']);
        });
    }
};
