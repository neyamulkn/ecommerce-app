<?php

namespace Modules\Ecommerce\Services;

use App\Models\Customer;
use Illuminate\Support\Facades\DB;
use Modules\Ecommerce\Models\EcommerceOrder;

class EcommerceCustomerEligibilityService
{
    public function matches(?Customer $customer, array $rules): bool
    {
        if (! $customer) {
            return false;
        }
        $orders = EcommerceOrder::query()->where('customer_id', $customer->id)
            ->whereIn('order_status', ['completed', 'partially_returned']);
        $stats = (clone $orders)->selectRaw('COUNT(*) as order_count, MAX(placed_at) as last_order_at')->first();
        $count = (int) $stats->order_count;
        if (isset($rules['min_orders']) && $count < $rules['min_orders']) { return false; }
        if (isset($rules['max_orders']) && $count > $rules['max_orders']) { return false; }
        $last = $stats->last_order_at ? \Illuminate\Support\Carbon::parse($stats->last_order_at) : null;
        if (! empty($rules['last_order_from']) && (! $last || $last->lt(\Illuminate\Support\Carbon::parse($rules['last_order_from'])->startOfDay()))) { return false; }
        if (! empty($rules['last_order_until']) && (! $last || $last->gt(\Illuminate\Support\Carbon::parse($rules['last_order_until'])->endOfDay()))) { return false; }
        if (isset($rules['inactive_days']) && $last && $last->gt(now()->subDays((int) $rules['inactive_days']))) { return false; }
        if (isset($rules['min_spending'])) {
            $paid = DB::table('invoices')->where('source_type', EcommerceOrder::MORPH_CLASS)
                ->whereIn('source_id', (clone $orders)->where('currency', $rules['currency'])->select('id'))
                ->whereNotIn('status', ['cancelled', 'void'])->sum('paid_amount');
            if ((float) $paid < (float) $rules['min_spending']) { return false; }
        }

        return true;
    }
}
