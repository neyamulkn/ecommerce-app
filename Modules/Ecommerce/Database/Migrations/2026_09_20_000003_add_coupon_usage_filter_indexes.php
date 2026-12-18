<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ecommerce_coupon_usages', function (Blueprint $table): void {
            $table->index(['coupon_id', 'id'], 'ecommerce_coupon_usage_coupon_id_index');
            $table->index(
                ['coupon_id', 'created_at', 'id'],
                'ecommerce_coupon_usage_coupon_created_index',
            );
        });
    }

    public function down(): void
    {
        Schema::table('ecommerce_coupon_usages', function (Blueprint $table): void {
            $table->dropIndex('ecommerce_coupon_usage_coupon_id_index');
            $table->dropIndex('ecommerce_coupon_usage_coupon_created_index');
        });
    }
};
