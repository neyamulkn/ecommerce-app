<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ecommerce_products', function (Blueprint $table): void {
            $table->string('product_structure', 20)->default('simple')->index();
        });
        Schema::create('ecommerce_product_bundles', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('product_id')->unique()->constrained('ecommerce_products')->cascadeOnDelete();
            $table->string('bundle_type', 20)->default('fixed');
            $table->string('pricing_type', 30);
            $table->decimal('pricing_value', 14, 2)->nullable();
            $table->timestamps();
        });
        Schema::create('ecommerce_product_bundle_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('bundle_id')->constrained('ecommerce_product_bundles')->cascadeOnDelete();
            $table->foreignId('component_product_id')->constrained('ecommerce_products')->restrictOnDelete();
            $table->foreignId('component_variant_id')->nullable()->constrained('ecommerce_product_variants')->restrictOnDelete();
            $table->string('variant_policy', 20)->default('fixed');
            $table->unsignedInteger('quantity')->default(1);
            $table->unsignedInteger('sort_order')->default(0);
            $table->unique(['bundle_id', 'component_product_id'], 'bundle_component_unique');
            $table->timestamps();
        });
        Schema::table('ecommerce_checkout_session_items', function (Blueprint $table): void {
            $table->json('configuration')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('ecommerce_checkout_session_items', fn (Blueprint $table) => $table->dropColumn('configuration'));
        Schema::dropIfExists('ecommerce_product_bundle_items');
        Schema::dropIfExists('ecommerce_product_bundles');
        Schema::table('ecommerce_products', fn (Blueprint $table) => $table->dropColumn('product_structure'));
    }
};
