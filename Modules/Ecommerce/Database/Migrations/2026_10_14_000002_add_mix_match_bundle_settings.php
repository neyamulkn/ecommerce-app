<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ecommerce_product_bundles', function (Blueprint $table): void {
            $table->unsignedSmallInteger('required_items')->nullable();
            $table->boolean('allow_repeated_items')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('ecommerce_product_bundles', fn (Blueprint $table) => $table->dropColumn(['required_items', 'allow_repeated_items']));
    }
};
