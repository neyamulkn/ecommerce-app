<?php

namespace Modules\Ecommerce\Services;

use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Modules\Ecommerce\Models\EcommerceCartItem;
use Modules\Ecommerce\Models\EcommerceProduct;

/** Delivery estimates for the product and cart pages. Checkout works out the charge again before an order is placed. */
class EcommerceShippingQuoteService
{
    public function __construct(
        private readonly EcommerceCartService $carts,
        private readonly EcommercePriceResolver $prices,
        private readonly EcommerceSettingsService $settings,
        private readonly EcommerceShippingCalculator $shipping,
        private readonly EcommerceShippingZoneService $zones,
        private readonly EcommerceCodService $cod,
    ) {}

    public function quote(Request $request, array $data): array
    {
        $rows = empty($data['product_id']) ? $this->cartRows($request, $data) : $this->productRow($data);
        $areaId = $this->zones->matchAddress(['location_id' => $data['location_id'] ?? null]);
        $customer = $this->carts->customer($request);
        $prices = $this->prices->quoteMany($rows, $request, $customer);
        $lines = $rows->map(fn (EcommerceCartItem $row): array => [
            'id' => $row->id,
            'line_total' => (float) $prices->get((string) $row->id)['unit_price'] * $row->quantity,
        ]);
        $quote = $this->shipping->quote($this->carts->shippingLines($rows, $lines), $areaId);
        $freeFrom = (float) $this->settings->value('checkout.free_shipping_minimum', 0);
        $isFree = $freeFrom > 0 && $lines->sum('line_total') >= $freeFrom;
        $shipping = $isFree || $quote['status'] !== EcommerceShippingCalculator::STATUS_READY ? 0.0 : $quote['total'];

        return [
            ...$this->shipping->present($quote, $areaId),
            'requires_shipping' => $rows->contains(fn (EcommerceCartItem $row): bool => $row->product->product_type === 'physical'),
            'cod' => $this->cod->offeredAtCheckout()
                ? $this->cod->offer($rows->pluck('product'), $lines->sum('line_total') + $shipping, $shipping, $areaId, $customer)
                : null,
            'total' => $quote['status'] === EcommerceShippingCalculator::STATUS_READY
                ? number_format($shipping, 2, '.', '')
                : null,
        ];
    }

    /** @return Collection<int, EcommerceCartItem> */
    private function cartRows(Request $request, array $data): Collection
    {
        [$cart] = $this->carts->current($request, false);

        return $cart
            ? $cart->items()
                ->with(['product', 'variant'])
                ->when($data['cart_item_ids'] ?? null, fn ($query, array $ids) => $query->whereIn('id', $ids))
                ->get()
                ->filter(fn (EcommerceCartItem $item): bool => $item->product !== null)
                ->values()
            : collect();
    }

    /** One product as an unsaved cart row, so both pages are priced the same way. */
    private function productRow(array $data): Collection
    {
        $product = EcommerceProduct::query()
            ->where('status', 'published')
            ->where('visibility', 'public')
            ->findOrFail($data['product_id']);
        $variant = empty($data['variant_id'])
            ? null
            : $product->variants()->where('is_active', true)->findOrFail($data['variant_id']);
        $row = (new EcommerceCartItem)->forceFill([
            'id' => 0,
            'product_id' => $product->id,
            'variant_id' => $variant?->id,
            'quantity' => (int) $data['quantity'],
            'configuration' => $data['configuration'] ?? null,
        ]);
        $row->setRelation('product', $product)->setRelation('variant', $variant);
        $product->setRelation('variants', collect($variant ? [$variant] : []));

        return collect([$row]);
    }
}
