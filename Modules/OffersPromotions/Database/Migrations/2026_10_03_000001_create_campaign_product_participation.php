<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('offers', function (Blueprint $table): void {
            $table->string('pricing_mode', 24)->default('automatic');
            $table->boolean('participation_required')->default(false);
            $table->decimal('fixed_offer_price', 15, 2)->nullable();
            $table->decimal('minimum_offer_price', 15, 2)->nullable();
            $table->decimal('maximum_offer_price', 15, 2)->nullable();
        });

        Schema::create('offer_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('offer_id')->constrained('offers')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('ecommerce_products')->cascadeOnDelete();
            $table->unsignedBigInteger('seller_id')->nullable();
            $table->foreignId('variant_id')->nullable()->constrained('ecommerce_product_variants')->cascadeOnDelete();
            $table->unsignedBigInteger('variant_key')->default(0);
            $table->string('status', 20)->default('pending');
            $table->decimal('offer_price', 15, 2)->nullable();
            $table->decimal('discount_percentage', 5, 2)->nullable();
            $table->unsignedInteger('offer_quantity')->nullable();
            $table->unsignedInteger('per_customer_limit')->nullable();
            $table->foreignId('submitted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->timestamps();

            $table->index(['offer_id', 'status', 'product_id'], 'offer_items_offer_lookup');
            $table->index(['seller_id', 'status', 'offer_id'], 'offer_items_seller_lookup');
            $table->index(['product_id', 'variant_id', 'status'], 'offer_items_product_lookup');
            $table->index(['offer_id', 'id'], 'offer_items_pagination_index');
            $table->unique(['offer_id', 'product_id', 'variant_key'], 'offer_items_variant_unique');
        });

        Schema::create('offer_item_usages', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('offer_item_id')->constrained('offer_items')->cascadeOnDelete();
            $table->foreignId('order_item_id')->constrained('ecommerce_order_items')->cascadeOnDelete();
            $table->unsignedInteger('quantity');
            $table->timestamp('released_at')->nullable();
            $table->timestamps();

            $table->unique('order_item_id');
            $table->index(['offer_item_id', 'released_at'], 'offer_item_usage_lookup');
        });

    }

    public function down(): void
    {
        Schema::dropIfExists('offer_item_usages');
        Schema::dropIfExists('offer_items');
        Schema::table('offers', function (Blueprint $table): void {
            $table->dropColumn([
                'pricing_mode', 'participation_required', 'fixed_offer_price',
                'minimum_offer_price', 'maximum_offer_price',
            ]);
        });
    }
};
