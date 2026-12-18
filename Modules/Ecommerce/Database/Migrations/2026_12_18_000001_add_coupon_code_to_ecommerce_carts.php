<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** A coupon applied on the cart page; checkout starts with it. */
    public function up(): void
    {
        Schema::table('ecommerce_carts', function (Blueprint $table): void {
            $table->string('coupon_code', 64)->nullable()->after('currency');
        });
    }

    public function down(): void
    {
        Schema::table('ecommerce_carts', function (Blueprint $table): void {
            $table->dropColumn('coupon_code');
        });
    }
};
