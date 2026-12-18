<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ecommerce_stock_movements', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('order_id')->nullable()->constrained('ecommerce_orders')->cascadeOnDelete();
            $table->foreignId('order_item_id')->nullable()->constrained('ecommerce_order_items')->nullOnDelete();
            $table->foreignId('return_id')->nullable()->constrained('ecommerce_returns')->nullOnDelete();
            $table->foreignId('product_id')->nullable()->constrained('ecommerce_products')->nullOnDelete();
            $table->foreignId('variant_id')->nullable()->constrained('ecommerce_product_variants')->nullOnDelete();
            $table->string('product_name');
            $table->string('sku')->nullable();
            $table->string('movement_type', 40)->index();
            $table->integer('quantity_change');
            $table->unsignedInteger('stock_before');
            $table->unsignedInteger('stock_after');
            $table->string('source', 30)->default('system');
            $table->text('note')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['order_id', 'id']);
            $table->index(['product_id', 'variant_id', 'id'], 'ecommerce_stock_product_variant_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ecommerce_stock_movements');
    }
};
