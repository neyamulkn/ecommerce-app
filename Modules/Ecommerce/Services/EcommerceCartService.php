<?php

namespace Modules\Ecommerce\Services;

use App\Models\Customer;
use App\Services\CurrencyService;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceCart;
use Modules\Ecommerce\Models\EcommerceCartItem;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceProductVariant;

class EcommerceCartService
{
    public function __construct(
        private readonly EcommercePriceResolver $prices,
        private readonly EcommerceSettingsService $settings,
        private readonly CurrencyService $currencies,
        private readonly EcommerceCouponService $coupons,
        private readonly EcommerceShippingCalculator $shipping,
    ) {}

    public function current(Request $request, bool $create = true): array
    {
        $rawToken = trim((string) $request->header('X-Cart-Token'));
        $tokenCart = $rawToken !== ''
            ? EcommerceCart::query()
                ->where('token_hash', hash('sha256', $rawToken))
                ->where('status', 'active')
                ->where(fn ($query) => $query->whereNull('expires_at')->orWhere('expires_at', '>', now()))
                ->first()
            : null;
        $customer = $this->customer($request);

        if ($customer) {
            $customerCart = EcommerceCart::query()
                ->where('customer_id', $customer->id)
                ->where('status', 'active')
                ->latest('id')
                ->first();

            $tokenBelongsToAnotherCustomer = $tokenCart?->customer_id
                && (int) $tokenCart->customer_id !== (int) $customer->id;

            if ($tokenBelongsToAnotherCustomer) {
                $tokenCart = null;
                $rawToken = '';
            }

            if ($tokenCart && ! $tokenCart->customer_id) {
                $customerCart = $this->mergeGuestCart($tokenCart, $customerCart, $customer);
                $rawToken = $this->rotateToken($customerCart);
            } elseif ($tokenCart && (int) $tokenCart->customer_id === (int) $customer->id) {
                $customerCart = $tokenCart;
            }

            if (! $customerCart && $create) {
                [$customerCart, $rawToken] = $this->createCart($customer);
            } elseif ($customerCart && ! $tokenCart) {
                $rawToken = $this->rotateToken($customerCart);
            }

            return [$customerCart, $rawToken];
        }

        if ($tokenCart) {
            if ($tokenCart->customer_id) {
                return $create ? $this->createCart() : [null, null];
            }

            return [$tokenCart, $rawToken];
        }

        return $create ? $this->createCart() : [null, null];
    }

    public function add(Request $request, array $data): array
    {
        [$cart, $rawToken] = $this->current($request);
        $product = $this->purchasableProduct((int) $data['product_id']);
        $variant = $this->variant($product, $data['variant_id'] ?? null);
        $quantity = (int) $data['quantity'];
        if ($product->product_structure === 'bundle') {
            app(EcommerceBundleService::class)->prepare($product, $data['configuration'] ?? [], true);
        }
        $lineKey = $this->lineKey($product->id, $variant?->id, $data['configuration'] ?? []);

        DB::transaction(function () use ($cart, $product, $variant, $quantity, $lineKey, $data): void {
            $item = EcommerceCartItem::query()
                ->where('cart_id', $cart->id)
                ->where('line_key', $lineKey)
                ->lockForUpdate()
                ->first();
            $nextQuantity = ($item?->quantity ?? 0) + $quantity;
            $this->validateQuantity($product, $variant, $nextQuantity);

            if ($item) {
                $item->update(['quantity' => $nextQuantity]);
            } else {
                $cart->items()->create([
                    'product_id' => $product->id,
                    'variant_id' => $variant?->id,
                    'line_key' => $lineKey,
                    'quantity' => $nextQuantity,
                    'configuration' => $data['configuration'] ?? null,
                ]);
            }

            $cart->update(['last_activity_at' => now()]);
        });

        return $this->summary($cart->refresh(), $request, $rawToken);
    }

    public function update(Request $request, EcommerceCartItem $item, int $quantity): array
    {
        [$cart, $rawToken] = $this->current($request);
        $this->ensureOwnsItem($cart, $item);
        $item->loadMissing(['product', 'variant']);
        if ($item->product->product_structure === 'bundle') {
            app(EcommerceBundleService::class)->prepare($item->product, $item->configuration ?? [], true);
        }
        $this->validateQuantity($item->product, $item->variant, $quantity);
        $item->update(['quantity' => $quantity]);
        $cart->update(['last_activity_at' => now()]);

        return $this->summary($cart, $request, $rawToken);
    }

    public function remove(Request $request, EcommerceCartItem $item): array
    {
        [$cart, $rawToken] = $this->current($request);
        $this->ensureOwnsItem($cart, $item);
        $item->delete();
        $cart->update(['last_activity_at' => now()]);

        return $this->summary($cart, $request, $rawToken);
    }

    /** Applies a coupon to the cart (null removes it). An invalid code is rejected and not saved. */
    public function applyCoupon(Request $request, ?string $code): array
    {
        return DB::transaction(function () use ($request, $code): array {
            [$cart, $token] = $this->current($request);
            $cart = EcommerceCart::query()->lockForUpdate()->findOrFail($cart->id);
            $cart->coupon_code = filled($code) ? strtoupper(trim($code)) : null;
            $summary = $this->summary($cart, $request, $token, strictCoupon: true);
            $cart->save();

            return $summary;
        });
    }

    public function summary(EcommerceCart $cart, Request $request, ?string $rawToken, bool $strictCoupon = false): array
    {
        $defaultCurrency = $this->currencies->defaultCode();
        if ($cart->currency !== $defaultCurrency) {
            $cart->forceFill(['currency' => $defaultCurrency])->save();
        }

        $cart->load([
            'items.product.categories:id,name,slug,parent_id',
            'items.product.thumbnailMedia:id,storage_profile_id,disk,path,thumbnail_path',
            'items.variant.imageMedia:id,storage_profile_id,disk,path,thumbnail_path',
        ]);
        $selectedVariants = $cart->items
            ->pluck('variant')
            ->filter(fn ($variant): bool => (bool) $variant?->is_active)
            ->groupBy('product_id');
        $cart->items->pluck('product')->filter()->unique('id')->each(
            fn (EcommerceProduct $product) => $product->setRelation(
                'variants',
                $selectedVariants->get($product->id, collect()),
            ),
        );
        $quotes = $this->prices->quoteMany($cart->items, $request, $this->customer($request));
        $subtotal = 0.0;
        $items = $cart->items->map(function (EcommerceCartItem $item) use ($quotes, &$subtotal): array {
            $quote = $quotes->get((string) $item->id);
            $lineTotal = (float) $quote['unit_price'] * $item->quantity;
            $subtotal += $lineTotal;
            $minimum = max(1, (int) $item->product->minimum_order_quantity);
            $maximum = (int) ($item->product->maximum_order_quantity ?: PHP_INT_MAX);
            $productAvailable = ! $item->product->trashed()
                && $item->product->status === 'published'
                && $item->product->visibility === 'public'
                && (! $item->variant_id || (bool) $item->variant?->is_active);

            return [
                'id' => $item->id,
                'product_id' => $item->product_id,
                'variant_id' => $item->variant_id,
                'title' => $item->product->title,
                'slug' => $item->product->slug,
                'sku' => $item->variant?->sku ?: $item->product->sku,
                'image' => $item->variant?->image ?: $item->product->feature_image,
                'variant' => $item->variant?->combination,
                'quantity' => $item->quantity,
                'bundle' => $quote['bundle'] ?? null,
                'unit' => $item->product->unit,
                'unit_price' => $quote['unit_price'],
                'regular_unit_price' => $quote['regular_price'],
                'line_total' => number_format($lineTotal, 2, '.', ''),
                'pricing_source' => $quote['pricing_source'],
                'pricing_rule_id' => $quote['pricing_rule_id'],
                'offer_id' => $quote['offer_id'] ?? null,
                'offer' => $quote['offer'] ?? null,
                'offer_discount' => $quote['offer_discount'] ?? 0,
                'coupon_allowed' => $quote['coupon_allowed'] ?? true,
                'is_sale' => (float) $quote['standard_price'] < (float) $quote['regular_price'],
                'category_ids' => $item->product->categories->modelKeys(),
                'requires_shipping' => $item->product->product_type === 'physical',
                'can_purchase' => $productAvailable && $quote['can_purchase'],
                'quantity_valid' => $item->quantity >= $minimum && $item->quantity <= $maximum,
                'in_stock' => ! $item->product->manage_stock || $this->availableStock($item->product, $item->variant) >= $item->quantity
                    || $item->product->allow_backorders,
            ];
        })->values();
        $delivery = $this->shipping->quote($this->shippingLines($cart->items, $items), null);
        $items = $items->map(fn (array $item): array => [
            ...$item,
            'shipping_charge' => $delivery['charges'][$item['id']]['total'] ?? 0,
        ]);
        [$coupon, $couponError] = $this->couponPreview($cart, $items, $request, $strictCoupon);
        $couponDiscount = (float) ($coupon['discount_total'] ?? 0);
        $freeShippingMinimum = (float) $this->settings->value('checkout.free_shipping_minimum', 0);
        $savings = $items->sum(fn (array $item): float => max(
            0,
            ((float) $item['regular_unit_price'] - (float) $item['unit_price']) * $item['quantity'],
        ));

        return [
            'cart_token' => $rawToken,
            'cart' => [
                'id' => $cart->id,
                'currency' => $cart->currency,
                'customer_id' => $cart->customer_id,
                'items' => $items,
                'items_count' => $items->sum('quantity'),
                'subtotal' => number_format($subtotal, 2, '.', ''),
                'savings_total' => number_format($savings, 2, '.', ''),
                'coupon_code' => $cart->coupon_code,
                'coupon_discount' => number_format($couponDiscount, 2, '.', ''),
                'coupon_error' => $couponError,
                // Progress toward free shipping; null when it is off or nothing ships.
                'free_shipping' => $freeShippingMinimum > 0 && $items->contains('requires_shipping', true) ? [
                    'minimum' => number_format($freeShippingMinimum, 2, '.', ''),
                    'remaining' => number_format(max(0, $freeShippingMinimum - max(0, $subtotal - $couponDiscount)), 2, '.', ''),
                ] : null,
                'can_checkout' => $items->isNotEmpty()
                    && $items->every(fn (array $item): bool => $item['can_purchase']
                        && $item['quantity_valid']
                        && $item['in_stock']),
            ],
        ];
    }

    /** Cart or checkout rows in the shape the shipping calculator reads. */
    public function shippingLines(Collection $rows, Collection $pricedItems): Collection
    {
        $lineTotals = $pricedItems->pluck('line_total', 'id');

        return $rows->toBase()->map(fn ($row): array => [
            'id' => $row->id,
            'product' => $row->product,
            'variant' => $row->variant,
            'quantity' => (int) $row->quantity,
            'line_total' => $lineTotals->get($row->id, 0),
        ]);
    }

    /** The cart coupon worked out on the items that can be bought: [coupon, error message]. */
    private function couponPreview(EcommerceCart $cart, Collection $items, Request $request, bool $strict): array
    {
        if (! filled($cart->coupon_code)) {
            return [null, null];
        }

        try {
            $eligible = $items->filter(fn (array $item): bool => $item['can_purchase'] && $item['in_stock'])->values()->all();

            return [$this->coupons->calculate($cart->coupon_code, $eligible, $this->customer($request), $cart->currency), null];
        } catch (ValidationException $exception) {
            if ($strict) {
                throw $exception;
            }

            return [null, data_get($exception->errors(), 'coupon.0')];
        }
    }

    public function customer(Request $request): ?Customer
    {
        $user = $request->user('sanctum') ?? $request->user();

        return $user?->customer;
    }

    private function createCart(?Customer $customer = null): array
    {
        $rawToken = Str::random(64);
        $cart = EcommerceCart::create([
            'token_hash' => hash('sha256', $rawToken),
            'customer_id' => $customer?->id,
            'currency' => $this->currencies->defaultCode(),
            'status' => 'active',
            'last_activity_at' => now(),
            'expires_at' => $customer
                ? null
                : now()->addDays((int) $this->settings->value('checkout.guest_cart_expiry_days', 30)),
        ]);

        return [$cart, $rawToken];
    }

    private function rotateToken(EcommerceCart $cart): string
    {
        $rawToken = Str::random(64);
        $cart->update(['token_hash' => hash('sha256', $rawToken)]);

        return $rawToken;
    }

    private function mergeGuestCart(
        EcommerceCart $guestCart,
        ?EcommerceCart $customerCart,
        Customer $customer,
    ): EcommerceCart {
        return DB::transaction(function () use ($guestCart, $customerCart, $customer): EcommerceCart {
            if (! $customerCart) {
                $guestCart->update(['customer_id' => $customer->id, 'expires_at' => null]);

                return $guestCart;
            }

            $guestItems = $guestCart->items()->lockForUpdate()->get();
            $existingItems = $customerCart->items()
                ->whereIn('line_key', $guestItems->pluck('line_key'))
                ->lockForUpdate()
                ->get()
                ->keyBy('line_key');

            $guestItems->each(function (EcommerceCartItem $guestItem) use ($customerCart, $existingItems): void {
                $existing = $existingItems->get($guestItem->line_key);
                if ($existing) {
                    $existing->increment('quantity', $guestItem->quantity);
                    $guestItem->delete();
                } else {
                    $guestItem->update(['cart_id' => $customerCart->id]);
                }
            });
            $guestCart->update(['status' => 'merged']);
            $customerCart->update(['last_activity_at' => now(), 'expires_at' => null]);

            return $customerCart;
        });
    }

    private function purchasableProduct(int $productId): EcommerceProduct
    {
        return EcommerceProduct::query()
            ->whereKey($productId)
            ->where('status', 'published')
            ->where('visibility', 'public')
            ->with('categories:id,name,slug,parent_id')
            ->firstOrFail();
    }

    private function variant(EcommerceProduct $product, mixed $variantId): ?EcommerceProductVariant
    {
        if (empty($product->variation_attributes)) {
            return null;
        }

        if (! $variantId) {
            throw ValidationException::withMessages(['variant_id' => 'Select a product variant.']);
        }

        return $product->variants()
            ->whereKey((int) $variantId)
            ->where('is_active', true)
            ->firstOrFail();
    }

    public function validateQuantity(
        EcommerceProduct $product,
        ?EcommerceProductVariant $variant,
        int $quantity,
    ): void {
        $minimum = max(1, (int) $product->minimum_order_quantity);
        $maximum = (int) ($product->maximum_order_quantity ?: PHP_INT_MAX);
        $stock = $this->availableStock($product, $variant);

        if ($quantity < $minimum || $quantity > $maximum) {
            throw ValidationException::withMessages([
                'quantity' => "Quantity must be between {$minimum} and ".($maximum === PHP_INT_MAX ? 'the allowed maximum' : $maximum).'.',
            ]);
        }
        if ($product->manage_stock && ! $product->allow_backorders && $quantity > $stock) {
            throw ValidationException::withMessages(['quantity' => "Only {$stock} items are available."]);
        }
    }

    private function availableStock(EcommerceProduct $product, ?EcommerceProductVariant $variant): int
    {
        return (int) ($variant?->stock ?? $product->stock);
    }

    private function lineKey(int $productId, ?int $variantId, array $configuration): string
    {
        ksort($configuration);
        if (isset($configuration['bundle_variants']) && is_array($configuration['bundle_variants'])) {
            ksort($configuration['bundle_variants']);
            $configuration['bundle_variants'] = array_map('intval', $configuration['bundle_variants']);
        }
        if (isset($configuration['bundle_items']) && is_array($configuration['bundle_items'])) {
            ksort($configuration['bundle_items']);
            $configuration['bundle_items'] = array_map('intval', $configuration['bundle_items']);
        }

        return hash('sha256', json_encode([$productId, $variantId, $configuration]));
    }

    private function ensureOwnsItem(EcommerceCart $cart, EcommerceCartItem $item): void
    {
        abort_unless((int) $item->cart_id === (int) $cart->id, 404);
    }
}
