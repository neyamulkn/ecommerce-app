<?php

use App\Services\PaymentMethodService;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        app(PaymentMethodService::class)->ensureGateway('sslcommerz', 'SSLCommerz', '/sslcommerz');
    }

    // The payment method stays, because old payments still use its name. Without the add-on it is never offered.
    public function down(): void {}
};
