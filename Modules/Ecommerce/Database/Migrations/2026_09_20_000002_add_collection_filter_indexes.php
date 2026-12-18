<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ecommerce_products', function (Blueprint $table): void {
            $table->index('regular_price', 'ecommerce_products_regular_price_index');
            $table->index('sale_price', 'ecommerce_products_sale_price_index');
            $table->index('stock', 'ecommerce_products_stock_index');
        });

        Schema::table('ecommerce_product_variants', function (Blueprint $table): void {
            $table->index(
                ['product_id', 'is_active', 'stock'],
                'ecommerce_variants_product_active_stock_index',
            );
        });
    }

    public function down(): void
    {
        Schema::table('ecommerce_product_variants', function (Blueprint $table): void {
            $table->dropIndex('ecommerce_variants_product_active_stock_index');
        });

        Schema::table('ecommerce_products', function (Blueprint $table): void {
            $table->dropIndex('ecommerce_products_regular_price_index');
            $table->dropIndex('ecommerce_products_sale_price_index');
            $table->dropIndex('ecommerce_products_stock_index');
        });
    }
};
