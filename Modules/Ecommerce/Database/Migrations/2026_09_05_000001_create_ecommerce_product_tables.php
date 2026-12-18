<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ecommerce_products', function (Blueprint $table): void {
            $table->id();
            $table->string('title');
            $table->string('slug')->unique();
            $table->text('short_description');
            $table->longText('description')->nullable();
            $table->string('product_type', 30)->default('physical')->index();
            $table->decimal('cost_price', 15, 2)->nullable();
            $table->decimal('regular_price', 15, 2);
            $table->decimal('sale_price', 15, 2)->nullable();
            $table->string('sku')->nullable()->unique();
            $table->string('barcode')->nullable()->index();
            $table->string('condition', 30)->default('new');
            $table->unsignedInteger('stock')->default(0);
            $table->unsignedInteger('low_stock_threshold')->default(5);
            $table->string('unit', 50)->default('Piece');
            $table->boolean('manage_stock')->default(true);
            $table->boolean('allow_backorders')->default(false);
            $table->unsignedInteger('minimum_order_quantity')->default(1);
            $table->unsignedInteger('maximum_order_quantity')->nullable();
            $table->unsignedInteger('maximum_per_customer')->nullable();
            $table->string('brand')->nullable()->index();
            $table->json('tags')->nullable();
            $table->foreignId('thumbnail_media_id')->nullable()->constrained('media')->nullOnDelete();
            $table->string('feature_image_alt')->nullable();
            $table->string('video_source', 30)->nullable();
            $table->text('video_url')->nullable();
            $table->string('shipping_type', 30)->default('flat');
            $table->decimal('shipping_cost', 15, 2)->nullable();
            $table->string('shipping_time')->nullable();
            $table->string('shipping_class')->nullable();
            $table->unsignedSmallInteger('handling_time')->default(0);
            $table->decimal('weight', 10, 3)->nullable();
            $table->decimal('length', 10, 2)->nullable();
            $table->decimal('width', 10, 2)->nullable();
            $table->decimal('height', 10, 2)->nullable();
            $table->decimal('package_weight', 10, 3)->nullable();
            $table->decimal('package_length', 10, 2)->nullable();
            $table->decimal('package_width', 10, 2)->nullable();
            $table->decimal('package_height', 10, 2)->nullable();
            $table->string('hs_code')->nullable();
            $table->boolean('contains_battery')->default(false);
            $table->boolean('is_fragile')->default(false);
            $table->string('warranty_profile')->default('none');
            $table->string('return_profile')->default('14-days');
            $table->string('digital_file_type', 30)->nullable();
            $table->text('digital_file_url')->nullable();
            $table->json('variation_attributes')->nullable();
            $table->json('specifications')->nullable();
            $table->string('meta_title')->nullable();
            $table->text('meta_description')->nullable();
            $table->string('status', 30)->default('draft')->index();
            $table->string('visibility', 30)->default('public')->index();
            $table->boolean('is_featured')->default(false)->index();
            $table->json('extensions')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['title', 'id'], 'ecommerce_products_title_id_index');
            $table->index(['status', 'title', 'id'], 'ecommerce_products_status_title_id_index');
        });

        Schema::create('ecommerce_product_categories', function (Blueprint $table): void {
            $table->foreignId('product_id')->constrained('ecommerce_products')->cascadeOnDelete();
            $table->foreignId('category_id')->constrained('categories')->cascadeOnDelete();
            $table->boolean('is_primary')->default(false);
            $table->timestamps();
            $table->primary(['product_id', 'category_id']);
            $table->index(['category_id', 'is_primary']);
        });

        Schema::create('ecommerce_product_variants', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('product_id')->constrained('ecommerce_products')->cascadeOnDelete();
            $table->json('combination');
            $table->string('sku')->nullable()->unique();
            $table->string('barcode')->nullable()->index();
            $table->decimal('cost_price', 15, 2)->nullable();
            $table->decimal('regular_price', 15, 2);
            $table->decimal('sale_price', 15, 2)->nullable();
            $table->unsignedInteger('stock')->default(0);
            $table->unsignedInteger('low_stock_threshold')->default(5);
            $table->decimal('weight', 10, 3)->nullable();
            $table->foreignId('image_media_id')->nullable()->constrained('media')->nullOnDelete();
            $table->boolean('is_active')->default(true)->index();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ecommerce_product_variants');
        Schema::dropIfExists('ecommerce_product_categories');
        Schema::dropIfExists('ecommerce_products');
    }
};
