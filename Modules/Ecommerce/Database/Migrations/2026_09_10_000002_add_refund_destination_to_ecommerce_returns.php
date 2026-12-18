<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ecommerce_returns', function (Blueprint $table): void {
            $table->string('refund_destination', 30)->default('original_payment')->after('refunded_amount');
        });
    }

    public function down(): void
    {
        Schema::table('ecommerce_returns', function (Blueprint $table): void {
            $table->dropColumn('refund_destination');
        });
    }
};
