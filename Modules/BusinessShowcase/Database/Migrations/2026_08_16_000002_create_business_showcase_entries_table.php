<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('business_showcase_entries', function (Blueprint $table): void {
            $table->id();
            $table->string('entry_type', 30)->index();
            $table->string('title');
            $table->string('slug');
            $table->text('short_description')->nullable();
            $table->longText('content')->nullable();
            $table->string('featured_image')->nullable();
            $table->string('website_url')->nullable();
            $table->date('started_at')->nullable();
            $table->date('completed_at')->nullable();
            $table->string('status')->default('draft')->index();
            $table->boolean('is_featured')->default(false)->index();
            $table->unsignedInteger('sort_order')->default(0)->index();
            $table->string('meta_title')->nullable();
            $table->text('meta_description')->nullable();
            $table->json('extra_data')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['entry_type', 'slug'], 'bs_entry_type_slug_unique');
            $table->index(['entry_type', 'status', 'sort_order'], 'bs_entry_type_status_sort_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('business_showcase_entries');
    }
};
