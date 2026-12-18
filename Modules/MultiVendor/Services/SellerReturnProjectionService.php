<?php

namespace Modules\MultiVendor\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Ecommerce\Models\EcommerceReturn;

class SellerReturnProjectionService
{
    public function project(EcommerceReturn $return): void
    {
        DB::transaction(function () use ($return): void {
            $return = EcommerceReturn::query()->lockForUpdate()->findOrFail($return->id);
            if ($return->request_group_uuid) {
                return;
            }

            $items = DB::table('ecommerce_return_items as return_items')
                ->join('ecommerce_order_items as order_items', 'order_items.id', '=', 'return_items.order_item_id')
                ->where('return_items.return_id', $return->id)
                ->orderBy('return_items.id')
                ->get([
                    'return_items.id',
                    'return_items.refund_amount',
                    'order_items.seller_id',
                    'order_items.seller_order_id',
                ]);

            if ($items->isEmpty()) {
                return;
            }

            $groupUuid = (string) Str::uuid();
            $groups = $items->groupBy(fn ($item): string => $item->seller_id
                ? 'seller:'.$item->seller_id
                : 'platform');

            foreach ($groups->values() as $index => $group) {
                $sellerId = $group->first()->seller_id ? (int) $group->first()->seller_id : null;
                $sellerOrderId = $group->first()->seller_order_id
                    ? (int) $group->first()->seller_order_id
                    : null;
                $amount = round((float) $group->sum('refund_amount'), 2);

                if ($index === 0) {
                    $groupReturn = $return;
                    $groupReturn->update([
                        'seller_id' => $sellerId,
                        'seller_order_id' => $sellerOrderId,
                        'request_group_uuid' => $groupUuid,
                        'requested_refund_amount' => $amount,
                    ]);
                } else {
                    $groupReturn = $return->replicate();
                    $groupReturn->return_number = $this->numberForGroup($return->return_number, $sellerId, $index);
                    $groupReturn->seller_id = $sellerId;
                    $groupReturn->seller_order_id = $sellerOrderId;
                    $groupReturn->request_group_uuid = $groupUuid;
                    $groupReturn->requested_refund_amount = $amount;
                    $groupReturn->refunded_amount = 0;
                    $groupReturn->save();

                    DB::table('ecommerce_return_items')
                        ->whereIn('id', $group->pluck('id'))
                        ->update(['return_id' => $groupReturn->id]);
                }
            }
        });
    }

    private function numberForGroup(string $base, ?int $sellerId, int $index): string
    {
        $suffix = $sellerId ? '-S'.$sellerId : '-P'.($index + 1);

        return substr($base, 0, 50 - strlen($suffix)).$suffix;
    }
}
