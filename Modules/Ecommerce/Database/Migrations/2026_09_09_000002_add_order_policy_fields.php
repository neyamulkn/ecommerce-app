<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ecommerce_products', function (Blueprint $table): void {
            $table->string('cancellation_policy', 30)->default('standard')->after('return_profile');
        });

        Schema::table('ecommerce_order_items', function (Blueprint $table): void {
            $table->string('cancellation_policy', 30)->default('standard')->after('pricing_snapshot');
            $table->string('return_profile', 30)->default('14-days')->after('cancellation_policy');
            $table->boolean('is_cancellable')->default(true)->after('return_profile');
            $table->boolean('is_returnable')->default(true)->after('is_cancellable');
            $table->unsignedSmallInteger('return_window_days')->nullable()->after('is_returnable');
            $table->unsignedInteger('cancelled_quantity')->default(0)->after('return_window_days');
            $table->decimal('cancelled_total', 14, 2)->default(0)->after('cancelled_quantity');
        });
    }

    public function down(): void
    {
        Schema::table('ecommerce_order_items', function (Blueprint $table): void {
            $table->dropColumn([
                'cancellation_policy', 'return_profile', 'is_cancellable',
                'is_returnable', 'return_window_days', 'cancelled_quantity', 'cancelled_total',
            ]);
        });

        Schema::table('ecommerce_products', function (Blueprint $table): void {
            $table->dropColumn('cancellation_policy');
        });
    }
};
