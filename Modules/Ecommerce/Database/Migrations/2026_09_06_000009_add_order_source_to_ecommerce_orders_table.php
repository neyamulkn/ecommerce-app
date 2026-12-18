<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('ecommerce_orders', 'sales_channel')) {
            Schema::table('ecommerce_orders', function (Blueprint $table): void {
                $table->string('sales_channel', 20)->default('storefront')->index();
            });
        }

        Schema::table('ecommerce_orders', function (Blueprint $table): void {
            $table->string('order_source', 30)->nullable()->after('sales_channel')->index();
        });
    }

    public function down(): void
    {
        Schema::table('ecommerce_orders', function (Blueprint $table): void {
            $table->dropColumn('order_source');
        });
    }
};
