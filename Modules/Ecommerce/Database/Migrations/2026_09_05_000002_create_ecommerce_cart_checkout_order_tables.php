<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ecommerce_carts', function (Blueprint $table): void {
            $table->id();
            $table->char('token_hash', 64)->unique();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->string('currency', 10)->default('BDT');
            $table->string('status', 20)->default('active')->index();
            $table->timestamp('last_activity_at')->nullable()->index();
            $table->timestamp('expires_at')->nullable()->index();
            $table->timestamps();

            $table->index(['customer_id', 'status']);
        });

        Schema::create('ecommerce_cart_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('cart_id')->constrained('ecommerce_carts')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('ecommerce_products')->cascadeOnDelete();
            $table->foreignId('variant_id')->nullable()->constrained('ecommerce_product_variants')->cascadeOnDelete();
            $table->char('line_key', 64);
            $table->unsignedInteger('quantity');
            $table->decimal('estimated_unit_price', 14, 2)->nullable();
            $table->string('pricing_source', 40)->nullable();
            $table->unsignedBigInteger('pricing_rule_id')->nullable();
            $table->json('configuration')->nullable();
            $table->timestamps();

            $table->unique(['cart_id', 'line_key']);
            $table->index(['cart_id', 'product_id', 'variant_id']);
        });

        Schema::create('ecommerce_checkout_sessions', function (Blueprint $table): void {
            $table->id();
            $table->char('token_hash', 64)->unique();
            $table->foreignId('cart_id')->nullable()->constrained('ecommerce_carts')->nullOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->string('source', 20);
            $table->string('status', 20)->default('active')->index();
            $table->string('currency', 10)->default('BDT');
            $table->json('contact')->nullable();
            $table->json('billing_address')->nullable();
            $table->json('shipping_address')->nullable();
            $table->string('shipping_method', 50)->nullable();
            $table->string('payment_method', 50)->nullable();
            $table->text('customer_note')->nullable();
            $table->timestamp('expires_at')->index();
            $table->timestamps();
        });

        Schema::create('ecommerce_checkout_session_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('checkout_session_id')->constrained('ecommerce_checkout_sessions')->cascadeOnDelete();
            $table->foreignId('cart_item_id')->nullable()->constrained('ecommerce_cart_items')->nullOnDelete();
            $table->foreignId('product_id')->constrained('ecommerce_products')->restrictOnDelete();
            $table->foreignId('variant_id')->nullable()->constrained('ecommerce_product_variants')->restrictOnDelete();
            $table->unsignedInteger('quantity');
            $table->timestamps();
        });

        Schema::create('ecommerce_orders', function (Blueprint $table): void {
            $table->id();
            $table->string('order_number', 40)->unique();
            $table->foreignId('checkout_session_id')->nullable()->constrained('ecommerce_checkout_sessions')->nullOnDelete();
            $table->string('sales_channel', 20)->default('storefront')->index();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->string('customer_name');
            $table->string('customer_email')->nullable()->index();
            $table->string('customer_phone', 40)->nullable()->index();
            $table->json('billing_address')->nullable();
            $table->json('shipping_address')->nullable();
            $table->string('currency', 10);
            $table->decimal('subtotal', 14, 2);
            $table->decimal('discount_total', 14, 2)->default(0);
            $table->decimal('shipping_total', 14, 2)->default(0);
            $table->decimal('tax_total', 14, 2)->default(0);
            $table->decimal('grand_total', 14, 2);
            $table->string('order_status', 30)->default('pending')->index();
            $table->string('payment_status', 30)->default('unpaid')->index();
            $table->string('payment_method', 50);
            $table->text('customer_note')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamp('placed_at')->nullable();
            $table->timestamps();
            $table->index(
                ['customer_id', 'order_status', 'placed_at'],
                'ecommerce_orders_customer_status_placed',
            );
        });

        Schema::create('ecommerce_order_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('order_id')->constrained('ecommerce_orders')->cascadeOnDelete();
            $table->foreignId('product_id')->nullable()->constrained('ecommerce_products')->nullOnDelete();
            $table->foreignId('variant_id')->nullable()->constrained('ecommerce_product_variants')->nullOnDelete();
            $table->string('product_name');
            $table->string('sku')->nullable();
            $table->json('variant_snapshot')->nullable();
            $table->unsignedInteger('quantity');
            $table->decimal('regular_unit_price', 14, 2);
            $table->decimal('unit_price', 14, 2);
            $table->decimal('line_total', 14, 2);
            $table->decimal('discount_total', 14, 2)->default(0);
            $table->string('pricing_source', 40)->nullable();
            $table->unsignedBigInteger('pricing_rule_id')->nullable();
            $table->json('pricing_snapshot')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ecommerce_order_items');
        Schema::dropIfExists('ecommerce_orders');
        Schema::dropIfExists('ecommerce_checkout_session_items');
        Schema::dropIfExists('ecommerce_checkout_sessions');
        Schema::dropIfExists('ecommerce_cart_items');
        Schema::dropIfExists('ecommerce_carts');
    }
};
