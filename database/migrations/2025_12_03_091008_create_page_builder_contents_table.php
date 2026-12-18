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
        Schema::create('page_builder_contents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('page_id')->constrained()->cascadeOnDelete();
            $table->string('widget_type'); // e.g., about_us, hero_slider
            $table->string('locale', 10)->default(config('app.locale', 'en'));
            $table->string('theme', 100)->default('default'); // layout of one theme; see ActiveThemeScope
            $table->string('title')->nullable();
            $table->string('subtitle')->nullable();
            $table->json('content')->nullable();
            $table->json('settings')->nullable();
            $table->integer('sort_order')->default(0);
            $table->timestamps();

            $table->index(['page_id', 'theme', 'locale']);
            $table->unique(['page_id', 'locale', 'theme', 'sort_order'], 'page_contents_page_locale_theme_sort_unique');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('page_builder_contents');
    }
};
