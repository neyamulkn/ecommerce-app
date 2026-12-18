<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ecommerce_orders', function (Blueprint $table): void {
            $table->string('payment_method', 50)->nullable()->change();
        });
    }

    public function down(): void
    {
        DB::table('ecommerce_orders')
            ->whereNull('payment_method')
            ->update(['payment_method' => 'cash']);

        Schema::table('ecommerce_orders', function (Blueprint $table): void {
            $table->string('payment_method', 50)->nullable(false)->change();
        });
    }
};
