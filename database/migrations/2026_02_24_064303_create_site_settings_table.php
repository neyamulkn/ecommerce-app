<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('site_settings', function (Blueprint $table) {
            $table->id();
            $table->string('key')->index();   // site_name, logo, meta_title
            $table->json('value')->nullable();
            $table->string('lang')->nullable()->index();
            $table->string('type')->default('json'); // string, boolean, integer, json, textarea, file
            $table->timestamps();
            $table->unique(['key', 'lang']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('site_settings');
    }
};
