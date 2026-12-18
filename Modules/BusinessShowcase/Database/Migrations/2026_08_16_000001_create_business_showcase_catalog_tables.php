<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('business_showcase_brands', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique();
            $table->string('logo')->nullable();
            $table->text('description')->nullable();
            $table->string('website_url')->nullable();
            $table->boolean('status')->default(true)->index();
            $table->unsignedInteger('sort_order')->default(0)->index();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('business_showcase_products', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('category_id')->nullable()->constrained('categories')->nullOnDelete();
            $table->foreignId('brand_id')->nullable()->constrained('business_showcase_brands')->nullOnDelete();
            $table->string('name');
            $table->string('slug')->unique();
            $table->string('sku')->nullable()->unique();
            $table->string('model')->nullable()->index();
            $table->text('short_description')->nullable();
            $table->longText('description')->nullable();
            $table->decimal('price', 14, 2)->nullable();
            $table->boolean('show_price')->default(true);
            $table->string('thumbnail')->nullable();
            $table->string('status')->default('draft')->index();
            $table->boolean('is_featured')->default(false)->index();
            $table->string('inquiry_mode')->default('whatsapp')->index();
            $table->string('inquiry_value')->nullable();
            $table->string('meta_title')->nullable();
            $table->text('meta_description')->nullable();
            $table->timestamp('published_at')->nullable()->index();
            $table->unsignedInteger('sort_order')->default(0)->index();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['category_id', 'status']);
            $table->index(['brand_id', 'status']);
        });

        Schema::create('business_showcase_product_specifications', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('product_id')->constrained('business_showcase_products')->cascadeOnDelete();
            $table->string('group_name')->nullable();
            $table->string('label');
            $table->text('value');
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->index(['product_id', 'group_name', 'sort_order'], 'bs_product_spec_group_sort_index');
        });

        Schema::create('business_showcase_product_related', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('product_id')->constrained('business_showcase_products')->cascadeOnDelete();
            $table->foreignId('related_product_id')->constrained('business_showcase_products')->cascadeOnDelete();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->unique(['product_id', 'related_product_id'], 'bs_product_related_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('business_showcase_product_related');
        Schema::dropIfExists('business_showcase_product_specifications');
        Schema::dropIfExists('business_showcase_products');
        Schema::dropIfExists('business_showcase_brands');
    }
};
