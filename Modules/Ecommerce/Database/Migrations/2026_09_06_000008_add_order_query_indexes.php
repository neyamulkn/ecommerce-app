<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ecommerce_orders', function (Blueprint $table): void {
            $table->index(['order_status', 'placed_at'], 'ecommerce_orders_status_placed_index');
            $table->index(['payment_status', 'placed_at'], 'ecommerce_orders_payment_placed_index');
            $table->index(['payment_method', 'placed_at'], 'ecommerce_orders_method_placed_index');
            $table->index(['customer_id', 'placed_at'], 'ecommerce_orders_customer_placed_index');
            $table->index(['assigned_to', 'placed_at'], 'ecommerce_orders_assignee_placed_index');
        });
    }

    public function down(): void
    {
        Schema::table('ecommerce_orders', function (Blueprint $table): void {
            $table->dropIndex('ecommerce_orders_status_placed_index');
            $table->dropIndex('ecommerce_orders_payment_placed_index');
            $table->dropIndex('ecommerce_orders_method_placed_index');
            $table->dropIndex('ecommerce_orders_customer_placed_index');
            $table->dropIndex('ecommerce_orders_assignee_placed_index');
        });
    }
};
