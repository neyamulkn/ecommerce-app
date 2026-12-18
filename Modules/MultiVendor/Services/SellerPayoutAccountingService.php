<?php

namespace Modules\MultiVendor\Services;

use App\Models\ExpenseCategory;
use App\Models\User;
use App\Services\CurrencyService;
use App\Services\Expense\ExpenseManager;
use Illuminate\Validation\ValidationException;
use Modules\MultiVendor\Models\SellerPayout;

class SellerPayoutAccountingService
{
    public function __construct(
        private readonly ExpenseManager $expenses,
        private readonly CurrencyService $currencies,
    ) {}

    public function recordPaidPayout(SellerPayout $payout, array $data, User $user): void
    {
        if ($payout->finance_expense_id || $payout->finance_payment_id) {
            return;
        }

        $currency = strtoupper((string) $payout->currency);
        if ($currency !== strtoupper($this->currencies->defaultCode())) {
            throw ValidationException::withMessages([
                'payout' => 'The payout currency must match the business currency before it can be paid.',
            ]);
        }

        $category = ExpenseCategory::query()
            ->where('slug', 'seller-payout')
            ->where('is_active', true)
            ->first(['id']);

        if (! $category) {
            throw ValidationException::withMessages([
                'payout' => 'The Seller Payout finance category is unavailable. Seed the Multi-Vendor module.',
            ]);
        }

        $payout->loadMissing('seller:id,display_name');
        $paymentDetails = is_array($data['payment_details'] ?? null)
            ? $data['payment_details']
            : [];
        $paidAt = $payout->paid_at ?? now();

        $expense = $this->expenses->create([
            'module_key' => 'multi-vendor',
            'paid_to' => $payout->seller->display_name,
            'reference_no' => $payout->payout_number,
            'expense_date' => $paidAt->toDateString(),
            'due_date' => $paidAt->toDateString(),
            'items' => [[
                'category_id' => $category->id,
                'item_name' => 'Seller Payout',
                'description' => "Settlement {$payout->payout_number} for {$payout->seller->display_name}",
                'quantity' => 1,
                'unit_price' => (float) $payout->amount,
            ]],
            'discount_type' => 'fixed',
            'discount_value' => 0,
            'tax_type' => 'fixed',
            'tax_value' => 0,
            'additional_charge' => 0,
            'round_off' => 0,
            'action' => 'approve',
            'pay_now' => true,
            'payment' => [
                'amount' => (float) $payout->amount,
                'date' => $paidAt->toDateString(),
                'method' => $data['payment_method'],
                'reference_no' => $data['payment_reference'] ?? null,
                'note' => $data['note'] ?? null,
                'method_info' => $paymentDetails['method_info'] ?? null,
                'meta' => [
                    'seller_id' => $payout->seller_id,
                    'seller_payout_id' => $payout->id,
                    'source' => 'seller_payout',
                    'source_locked' => true,
                    'payment_details' => $paymentDetails,
                ],
            ],
            'internal_note' => filled($data['note'] ?? null) ? trim($data['note']) : null,
        ], [], null, $user->id);

        $payment = $expense->payments()->latest('id')->firstOrFail();
        $payout->forceFill([
            'finance_expense_id' => $expense->id,
            'finance_payment_id' => $payment->id,
        ])->save();
    }
}
