<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ecommerce_shipments', function (Blueprint $table): void {
            // Filled only for parcels sent through a courier add-on.
            $table->string('courier_provider', 40)->nullable()->after('tracking_url');
            $table->string('courier_reference', 100)->nullable()->after('courier_provider');
            $table->string('courier_state', 20)->nullable()->after('courier_reference');
            $table->string('courier_status', 100)->nullable()->after('courier_state');
            $table->string('courier_error')->nullable()->after('courier_status');
            // In the order's currency.
            $table->decimal('cod_amount', 15, 2)->nullable()->after('courier_error');
            $table->timestamp('cod_received_at')->nullable()->after('cod_amount');
            $table->timestamp('courier_booked_at')->nullable()->after('cod_received_at');
            $table->timestamp('courier_checked_at')->nullable()->after('courier_booked_at');

            $table->index(['courier_provider', 'courier_reference'], 'ecommerce_shipments_courier_reference_index');
            $table->index(['courier_state', 'courier_checked_at'], 'ecommerce_shipments_courier_state_index');
        });
    }

    public function down(): void
    {
        Schema::table('ecommerce_shipments', function (Blueprint $table): void {
            $table->dropIndex('ecommerce_shipments_courier_reference_index');
            $table->dropIndex('ecommerce_shipments_courier_state_index');
            $table->dropColumn([
                'courier_provider', 'courier_reference', 'courier_state', 'courier_status', 'courier_error',
                'cod_amount', 'cod_received_at', 'courier_booked_at', 'courier_checked_at',
            ]);
        });
    }
};
