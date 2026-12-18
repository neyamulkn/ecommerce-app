<?php

namespace Modules\MultiVendor\Services;

use App\Services\CurrencyService;
use Illuminate\Support\Facades\DB;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Models\SellerPayout;

class SellerBalanceService
{
    public function __construct(private readonly CurrencyService $currencies) {}

    public function summary(Seller $seller): array
    {
        $currency = $this->currencies->defaultCode();
        $totals = DB::table('seller_ledger_entries')
            ->where('seller_id', $seller->id)
            ->where('currency', $currency)
            ->selectRaw("COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount ELSE -amount END), 0) as lifetime_balance")
            ->selectRaw("COALESCE(SUM(CASE WHEN available_at <= ? THEN CASE WHEN direction = 'credit' THEN amount ELSE -amount END ELSE 0 END), 0) as matured_balance", [now()])
            ->selectRaw("COALESCE(SUM(CASE WHEN available_at > ? THEN CASE WHEN direction = 'credit' THEN amount ELSE -amount END ELSE 0 END), 0) as pending_balance", [now()])
            ->selectRaw("COALESCE(SUM(CASE WHEN entry_type = 'sale_earning' THEN gross_amount WHEN entry_type = 'return_reversal' THEN -gross_amount ELSE 0 END), 0) as gross_sales")
            ->selectRaw("COALESCE(SUM(CASE WHEN entry_type = 'sale_earning' THEN commission_amount WHEN entry_type = 'return_reversal' THEN -commission_amount ELSE 0 END), 0) as platform_commission")
            ->first();

        $reserved = (float) SellerPayout::query()
            ->where('seller_id', $seller->id)
            ->where('currency', $currency)
            ->whereIn('status', ['requested', 'approved', 'processing'])
            ->sum('amount');
        $matured = (float) ($totals?->matured_balance ?? 0);

        return [
            'currency' => $currency,
            'available_balance' => round(max(0, $matured - $reserved), 2),
            'negative_balance' => round(max(0, -($matured - $reserved)), 2),
            'pending_balance' => round(max(0, (float) ($totals?->pending_balance ?? 0)), 2),
            'reserved_balance' => round($reserved, 2),
            'lifetime_balance' => round((float) ($totals?->lifetime_balance ?? 0), 2),
            'gross_sales' => round((float) ($totals?->gross_sales ?? 0), 2),
            'platform_commission' => round((float) ($totals?->platform_commission ?? 0), 2),
        ];
    }
}
