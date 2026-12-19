<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ecommerce_shipping_zones', function (Blueprint $table): void {
            $table->id();
            $table->string('name', 120);
            $table->decimal('base_charge', 14, 2)->default(0);
            $table->decimal('included_weight', 8, 2)->default(1);
            $table->decimal('extra_charge', 14, 2)->default(0);
            $table->decimal('free_over', 14, 2)->nullable();
            $table->unsignedSmallInteger('min_days')->nullable();
            $table->unsignedSmallInteger('max_days')->nullable();
            // Covers every area that no other zone lists.
            $table->boolean('is_fallback')->default(false);
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->index(['is_active', 'sort_order']);
        });

        Schema::create('ecommerce_shipping_zone_locations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('zone_id')->constrained('ecommerce_shipping_zones')->cascadeOnDelete();
            // One zone per location, so an address never has two prices.
            $table->foreignId('location_id')->unique()->constrained('locations')->cascadeOnDelete();
        });

        Schema::table('ecommerce_order_items', function (Blueprint $table): void {
            // The item's share of the delivery charge the customer paid.
            $table->decimal('shipping_total', 14, 2)->default(0)->after('discount_total');
        });
    }

    public function down(): void
    {
        Schema::table('ecommerce_order_items', fn (Blueprint $table) => $table->dropColumn('shipping_total'));
        Schema::dropIfExists('ecommerce_shipping_zone_locations');
        Schema::dropIfExists('ecommerce_shipping_zones');
    }
};
