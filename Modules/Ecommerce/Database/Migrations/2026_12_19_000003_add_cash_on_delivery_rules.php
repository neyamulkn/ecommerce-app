<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ecommerce_shipping_zones', function (Blueprint $table): void {
            $table->boolean('cod_allowed')->default(true)->after('max_days');
        });
        Schema::table('ecommerce_products', function (Blueprint $table): void {
            $table->boolean('cod_allowed')->default(true)->after('is_fragile');
        });
        Schema::table('ecommerce_orders', function (Blueprint $table): void {
            // What the customer pays for cash on delivery, on top of shipping.
            $table->decimal('payment_fee', 14, 2)->default(0)->after('shipping_total');
            // Guests are recognised by phone when repeated cancellations stop cash on delivery.
            $table->index(['customer_phone', 'order_status']);
        });
    }

    public function down(): void
    {
        Schema::table('ecommerce_orders', function (Blueprint $table): void {
            $table->dropIndex(['customer_phone', 'order_status']);
            $table->dropColumn('payment_fee');
        });
        Schema::table('ecommerce_products', fn (Blueprint $table) => $table->dropColumn('cod_allowed'));
        Schema::table('ecommerce_shipping_zones', fn (Blueprint $table) => $table->dropColumn('cod_allowed'));
    }
};
