<?php

namespace Modules\Ecommerce\Services;

use App\Models\Customer;
use App\Models\PaymentMethod;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Modules\Ecommerce\Contracts\SellerShippingPolicy;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceProduct;

/** Cash on delivery: who may use it, what it costs, and what has to be paid in advance (Ecommerce settings → Cash on delivery). */
class EcommerceCodService
{
    public const METHOD_NAME = 'Cash on delivery';

    public function __construct(
        private readonly EcommerceSettingsService $settings,
        private readonly EcommerceShippingZoneService $zones,
        private readonly SellerShippingPolicy $sellers,
    ) {}

    /** A cash method chosen at checkout is always paid to the courier. */
    public function isCod(?PaymentMethod $method): bool
    {
        return $method !== null && data_get($method->configuration, 'type') === 'cash';
    }

    /** The method staff use for a cash on delivery order. */
    public function method(): ?PaymentMethod
    {
        return PaymentMethod::query()
            ->where('is_active', true)
            ->availableFor('receive')
            ->orderBy('sort_order')
            ->get()
            ->first(fn (PaymentMethod $method): bool => $this->isCod($method));
    }

    public function enabled(): bool
    {
        return (bool) $this->option('enabled');
    }

    public function offeredAtCheckout(): bool
    {
        return $this->enabled()
            && $this->settings->checkoutPaymentMethods()->contains(fn (PaymentMethod $method): bool => $this->isCod($method));
    }

    /**
     * What cash on delivery means for these products. `total` is the order without the cash on delivery charge.
     *
     * @param  Collection<int, EcommerceProduct>  $products
     * @return array{available: bool, reason: ?array{text: string, values: array<string, mixed>}, fee: float, advance: float}
     */
    public function offer(
        Collection $products,
        float $total,
        float $shipping,
        ?int $areaId,
        ?Customer $customer,
        ?string $phone = null,
    ): array {
        $reason = $this->blockedBy($products, $total, $areaId, $customer, $phone);
        $fee = $reason ? 0.0 : $this->feeFor($total);

        return [
            'available' => $reason === null,
            'reason' => $reason,
            'fee' => $fee,
            'advance' => $reason ? 0.0 : $this->advanceFor($total + $fee, $shipping),
        ];
    }

    public function feeType(): string
    {
        return (string) $this->option('fee_type');
    }

    public function feeFor(float $total): float
    {
        $freeFrom = (float) $this->option('fee_free_from');
        if ($total <= 0 || ($freeFrom > 0 && $total >= $freeFrom)) {
            return 0.0;
        }
        $value = (float) $this->option('fee_value');

        return match ($this->feeType()) {
            'fixed' => round($value, 2),
            'percent' => round($total * $value / 100, 2),
            default => 0.0,
        };
    }

    public function advanceInstructions(): ?string
    {
        return trim((string) $this->option('advance_instructions')) ?: null;
    }

    /** A reason as plain text, for API errors; the storefront translates `text` and formats the amount itself. */
    public function explain(array $reason, string $currency): string
    {
        return strtr($reason['text'], collect($reason['values'])
            ->mapWithKeys(fn (mixed $value, string $key): array => [
                '{'.$key.'}' => $key === 'amount' ? format_currency((float) $value, $currency) : (string) $value,
            ])->all());
    }

    private function advanceFor(float $total, float $shipping): float
    {
        if ($total < (float) $this->option('advance_from')) {
            return 0.0;
        }

        return min($total, match ($this->option('advance_type')) {
            'shipping' => round($shipping, 2),
            'percent' => round($total * (float) $this->option('advance_value') / 100, 2),
            default => 0.0,
        });
    }

    /** @return ?array{text: string, values: array<string, mixed>} */
    private function blockedBy(Collection $products, float $total, ?int $areaId, ?Customer $customer, ?string $phone): ?array
    {
        $because = fn (string $text, array $values = []): array => ['text' => $text, 'values' => $values];

        if (! $this->enabled()) {
            return $because('Cash on delivery is not available.');
        }
        $products = $this->withBundleProducts($products);
        if (! $products->contains('product_type', 'physical')) {
            return $because('Digital products cannot be paid on delivery.');
        }
        $refused = $products->first(fn (EcommerceProduct $product): bool => $product->cod_allowed === false);
        if ($refused) {
            return $because('Not available for {product}.', ['product' => $refused->title]);
        }
        $sellerIds = $products->pluck('seller_id')->filter()->unique()->map(fn ($id): int => (int) $id)->values()->all();
        $shops = $sellerIds === [] ? [] : $this->sellers->sellersWithoutCod($sellerIds);
        if ($shops !== []) {
            return $because('{shop} does not accept cash on delivery.', ['shop' => reset($shops)]);
        }
        if ($areaId && ($this->zones->zoneFor($areaId)['cod_allowed'] ?? true) === false) {
            return $because('Not available in your delivery area.');
        }
        if (! $customer && ! $this->option('allow_guests')) {
            return $because('Sign in to pay on delivery.');
        }
        $minimum = (float) $this->option('minimum_order');
        if ($total < $minimum) {
            return $because('Available for orders from {amount}.', ['amount' => $minimum]);
        }
        $maximum = (float) $this->option('maximum_order');
        if ($maximum > 0 && $total > $maximum) {
            return $because('Available for orders up to {amount}.', ['amount' => $maximum]);
        }
        $firstOrderMaximum = (float) $this->option('new_customer_maximum');
        if ($firstOrderMaximum > 0 && $total > $firstOrderMaximum && ! $this->hasCompletedOrder($customer)) {
            return $because('Available up to {amount} until your first order is delivered.', ['amount' => $firstOrderMaximum]);
        }
        if ($this->cancelsTooOften($customer, $phone)) {
            return $because('Not available because earlier orders were cancelled. Please pay in advance.');
        }

        return null;
    }

    /** A bundle ships the products inside it, so their rules count too. */
    private function withBundleProducts(Collection $products): Collection
    {
        return $products->toBase()->flatMap(fn (EcommerceProduct $product): array => [
            $product,
            ...($product->product_structure === 'bundle' && $product->relationLoaded('bundle')
                ? $product->bundle?->items->pluck('product')->filter()->all() ?? []
                : []),
        ]);
    }

    private function hasCompletedOrder(?Customer $customer): bool
    {
        return $customer && EcommerceOrder::query()
            ->where('customer_id', $customer->id)
            ->where('order_status', 'completed')
            ->exists();
    }

    /** Good customers cancel sometimes too: only those who cancelled more than they received are stopped. */
    private function cancelsTooOften(?Customer $customer, ?string $phone): bool
    {
        $limit = (int) $this->option('block_after_cancellations');
        if ($limit <= 0 || (! $customer && blank($phone))) {
            return false;
        }
        $counts = EcommerceOrder::query()
            ->where(fn (Builder $query) => $query
                ->when($customer, fn (Builder $query) => $query->orWhere('customer_id', $customer->id))
                ->when(filled($phone), fn (Builder $query) => $query->orWhere('customer_phone', trim((string) $phone))))
            ->whereIn('order_status', ['cancelled', 'completed'])
            ->whereNotNull('metadata->cod')
            ->selectRaw('order_status, COUNT(*) as total')
            ->groupBy('order_status')
            ->pluck('total', 'order_status');
        $cancelled = (int) $counts->get('cancelled', 0);

        return $cancelled >= $limit && $cancelled > (int) $counts->get('completed', 0);
    }

    private function option(string $key): mixed
    {
        return $this->settings->value('cod.'.$key);
    }
}
