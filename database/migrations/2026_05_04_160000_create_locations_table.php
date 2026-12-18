<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('locations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('parent_id')->nullable()->constrained('locations')->nullOnDelete();
            $table->string('type', 30)->default('country')->index(); // e.g., country, state, city, etc.
            $table->string('name');
            $table->string('slug')->unique();
            $table->string('country_code', 10)->nullable()->index();
            $table->string('postal_code', 30)->nullable()->index();
            $table->string('timezone', 80)->nullable();
            $table->string('currency_code', 10)->nullable();
            $table->string('phone_code', 20)->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->string('image')->nullable(); // Image path
            $table->string('banner_image')->nullable(); // Banner image path
            $table->boolean('is_featured')->default(false)->index();
            $table->json('supported_modules')->nullable();
            $table->text('description')->nullable();
            $table->integer('sort_order')->default(0);
            $table->boolean('status')->default(true)->index();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['parent_id', 'status']);
            $table->index(['type', 'status', 'sort_order', 'name'], 'locations_type_status_sort_name_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('locations');
    }
};
