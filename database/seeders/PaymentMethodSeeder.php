<?php

namespace Database\Seeders;

use App\Models\PaymentMethod;
use Illuminate\Database\Seeder;

class PaymentMethodSeeder extends Seeder
{
    public function run(): void
    {
        $methods = [
            ['key' => 'cash', 'name' => 'Cash', 'type' => 'cash', 'direction' => 'both', 'checkout' => true],
            ['key' => 'bank_transfer', 'name' => 'Bank Transfer', 'type' => 'bank', 'direction' => 'both', 'checkout' => true],
            ['key' => 'mobile_wallet', 'name' => 'Mobile Wallet', 'type' => 'mobile_wallet', 'direction' => 'both', 'checkout' => false],
            ['key' => 'card', 'name' => 'Card (Credit / Debit)', 'type' => 'card', 'direction' => 'receive', 'checkout' => false],
            ['key' => 'cheque', 'name' => 'Cheque / Check', 'type' => 'cheque', 'direction' => 'both', 'checkout' => false],
            // ['key' => 'cash_on_delivery', 'name' => 'Cash on Delivery', 'type' => 'cash', 'direction' => 'receive', 'checkout' => true],
            ['key' => 'other', 'name' => 'Other', 'type' => 'other', 'direction' => 'both', 'checkout' => false],
        ];

        foreach ($methods as $index => $method) {
            $paymentMethod = PaymentMethod::withTrashed()->firstOrNew(['key' => $method['key']]);
            $isNew = ! $paymentMethod->exists;

            $paymentMethod->fill([
                'name' => $method['name'],
                'is_system' => true,
                'configuration' => [
                    ...($paymentMethod->configuration ?? []),
                    'type' => $method['type'],
                ],
                ...($isNew ? [
                    'direction' => $method['direction'],
                    'is_active' => true,
                    'is_checkout_enabled' => $method['checkout'],
                    'sort_order' => $index + 1,
                ] : []),
            ]);
            $paymentMethod->deleted_at = null;
            $paymentMethod->save();
        }
    }
}
