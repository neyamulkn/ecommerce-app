<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('ecommerce_orders')
            && Schema::hasColumn('ecommerce_orders', 'status')
            && ! Schema::hasColumn('ecommerce_orders', 'order_status')) {
            Schema::table('ecommerce_orders', function (Blueprint $table): void {
                $table->renameColumn('status', 'order_status');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('ecommerce_orders')
            && Schema::hasColumn('ecommerce_orders', 'order_status')
            && ! Schema::hasColumn('ecommerce_orders', 'status')) {
            Schema::table('ecommerce_orders', function (Blueprint $table): void {
                $table->renameColumn('order_status', 'status');
            });
        }
    }
};
