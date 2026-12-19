<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // A seller's own rate for a store zone; without a row the zone's rate applies.
        Schema::create('seller_shipping_rates', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('seller_id')->constrained('sellers')->cascadeOnDelete();
            $table->foreignId('zone_id')->constrained('ecommerce_shipping_zones')->cascadeOnDelete();
            $table->decimal('base_charge', 14, 2)->default(0);
            $table->decimal('included_weight', 8, 2)->default(1);
            $table->decimal('extra_charge', 14, 2)->default(0);
            $table->decimal('free_over', 14, 2)->nullable();
            $table->unsignedSmallInteger('min_days')->nullable();
            $table->unsignedSmallInteger('max_days')->nullable();
            $table->timestamps();

            $table->unique(['zone_id', 'seller_id']);
        });

        Schema::table('seller_orders', function (Blueprint $table): void {
            // The delivery charge paid out to the seller; 0 when the marketplace keeps it.
            $table->decimal('shipping_earning', 14, 2)->default(0)->after('seller_net_total');
        });
    }

    public function down(): void
    {
        Schema::table('seller_orders', fn (Blueprint $table) => $table->dropColumn('shipping_earning'));
        Schema::dropIfExists('seller_shipping_rates');
    }
};
