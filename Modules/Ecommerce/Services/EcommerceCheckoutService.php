<?php

namespace Modules\Ecommerce\Services;

use App\Models\Customer;
use App\Models\Location;
use App\Models\PaymentMethod;
use App\Services\AttachmentRegistryService;
use App\Services\CurrencyService;
use App\Services\Invoice\InvoiceManager;
use App\Services\StoreCreditService;
use App\Support\Payments\GatewayException;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceCartItem;
use Modules\Ecommerce\Models\EcommerceCheckoutSession;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceProductVariant;
use Modules\Ecommerce\Support\OrderShipping;

class EcommerceCheckoutService
{
    public function __construct(
        private readonly EcommerceCartService $carts,
        private readonly EcommercePriceResolver $prices,
        private readonly EcommerceSettingsService $settings,
        private readonly EcommerceOrderBillingService $billing,
        private readonly EcommerceOrderApprovalService $orderApproval,
        private readonly EcommerceOrderLifecycleService $lifecycle,
        private readonly EcommerceOrderActivityService $activities,
        private readonly EcommerceOrderNotifier $notifier,
        private readonly EcommerceInventoryService $inventory,
        private readonly EcommerceOrderPolicyService $orderPolicies,
        private readonly AttachmentRegistryService $attachments,
        private readonly StoreCreditService $storeCredit,
        private readonly InvoiceManager $invoices,
        private readonly CurrencyService $currencies,
        private readonly EcommerceCouponService $coupons,
        private readonly EcommerceShippingCalculator $shipping,
        private readonly EcommerceCodService $cod,
        private readonly EcommerceShippingZoneService $shippingZones,
        private readonly EcommerceOnlinePaymentService $onlinePayments,
    ) {}

    public function start(Request $request, array $data): array
    {
        $customer = $this->carts->customer($request);
        $rawToken = Str::random(64);
        $session = DB::transaction(function () use ($request, $data, $customer, $rawToken): EcommerceCheckoutSession {
            $session = EcommerceCheckoutSession::create([
                'token_hash' => hash('sha256', $rawToken),
                'customer_id' => $customer?->id,
                'source' => $data['source'],
                'currency' => $this->currencies->defaultCode(),
                'status' => 'active',
                'contact' => $customer ? [
                    'name' => $customer->name,
                    'email' => $customer->email,
                    'phone' => $customer->phone,
                ] : null,
                'expires_at' => now()->addMinutes(
                    (int) $this->settings->value('checkout.checkout_session_minutes', 60),
                ),
            ]);

            if ($data['source'] === 'cart') {
                [$cart] = $this->carts->current($request, false);
                if (! $cart) {
                    throw ValidationException::withMessages(['cart' => 'Your cart is empty.']);
                }

                $items = $cart->items()
                    ->with([
                        'product.thumbnailMedia:id,storage_profile_id,disk,path,thumbnail_path',
                        'variant.imageMedia:id,storage_profile_id,disk,path,thumbnail_path',
                    ])
                    ->whereIn('id', array_unique($data['cart_item_ids']))
                    ->get();
                if ($items->count() !== count(array_unique($data['cart_item_ids']))) {
                    throw ValidationException::withMessages(['cart_item_ids' => 'One or more selected items are invalid.']);
                }
                $items->each(function (EcommerceCartItem $item): void {
                    if ($item->product->product_structure === 'bundle') {
                        app(EcommerceBundleService::class)->prepare($item->product, $item->configuration ?? [], true);
                    }
                });
                $items->each(fn (EcommerceCartItem $item) => $this->carts->validateQuantity(
                    $item->product,
                    $item->variant,
                    $item->quantity,
                ));

                $session->update(['cart_id' => $cart->id, 'coupon_code' => $cart->coupon_code]);
                $items->each(fn (EcommerceCartItem $item) => $session->items()->create([
                    'cart_item_id' => $item->id,
                    'configuration' => $item->configuration,
                    'product_id' => $item->product_id,
                    'variant_id' => $item->variant_id,
                    'quantity' => $item->quantity,
                ]));
            } else {
                $product = EcommerceProduct::query()
                    ->whereKey($data['product_id'])
                    ->where('status', 'published')
                    ->where('visibility', 'public')
                    ->firstOrFail();
                $variant = ! empty($product->variation_attributes)
                    ? $product->variants()->whereKey($data['variant_id'] ?? 0)->where('is_active', true)->first()
                    : null;

                if (! empty($product->variation_attributes) && ! $variant) {
                    throw ValidationException::withMessages(['variant_id' => 'Select a valid product variant.']);
                }
                if ($product->product_structure === 'bundle') {
                    app(EcommerceBundleService::class)->prepare($product, $data['configuration'] ?? [], true);
                }
                $this->carts->validateQuantity($product, $variant, (int) $data['quantity']);

                $session->items()->create([
                    'product_id' => $product->id,
                    'configuration' => $data['configuration'] ?? null,
                    'variant_id' => $variant?->id,
                    'quantity' => (int) $data['quantity'],
                ]);
            }

            return $session;
        });

        try {
            return $this->summary($session, $request, $rawToken);
        } catch (ValidationException $exception) {
            // The cart's coupon may not fit the items picked for checkout: start without it.
            if (! $session->coupon_code || ! array_key_exists('coupon', $exception->errors())) {
                throw $exception;
            }
            $session->update(['coupon_code' => null]);

            return $this->summary($session, $request, $rawToken);
        }
    }

    public function current(Request $request): array
    {
        return $this->resolveSession($request);
    }

    public function summary(
        EcommerceCheckoutSession $session,
        Request $request,
        string $rawToken,
        bool $lockCoupon = false,
        bool $strictCoupon = true,
        ?string $selectedPaymentMethod = null,
    ): array {
        $session->load([
            'items.product.categories:id,name,slug,parent_id',
            'items.product.thumbnailMedia:id,storage_profile_id,disk,path,thumbnail_path',
            'items.variant.imageMedia:id,storage_profile_id,disk,path,thumbnail_path',
        ]);
        $selectedVariants = $session->items
            ->pluck('variant')
            ->filter(fn ($variant): bool => (bool) $variant?->is_active)
            ->groupBy('product_id');
        $session->items->pluck('product')->filter()->unique('id')->each(
            fn (EcommerceProduct $product) => $product->setRelation(
                'variants',
                $selectedVariants->get($product->id, collect()),
            ),
        );
        $customer = $this->carts->customer($request);
        $quotes = $this->prices->quoteMany($session->items, $request, $customer);
        $subtotal = 0.0;
        $requiresShipping = false;

        $items = $session->items->map(function ($item) use (
            $quotes,
            &$subtotal,
            &$requiresShipping,
        ): array {
            $quote = $quotes->get((string) $item->id);
            $lineTotal = (float) $quote['unit_price'] * $item->quantity;
            $subtotal += $lineTotal;
            $productAvailable = ! $item->product->trashed()
                && $item->product->status === 'published'
                && $item->product->visibility === 'public'
                && (! $item->variant_id || (bool) $item->variant?->is_active);

            if ($item->product->product_type === 'physical') {
                $requiresShipping = true;
            }

            return [
                'id' => $item->id,
                'cart_item_id' => $item->cart_item_id,
                'product_id' => $item->product_id,
                'variant_id' => $item->variant_id,
                'title' => $item->product->title,
                'sku' => $item->variant?->sku ?: $item->product->sku,
                'image' => $item->variant?->image ?: $item->product->feature_image,
                'variant' => $item->variant?->combination,
                'quantity' => $item->quantity,
                'bundle' => $quote['bundle'] ?? null,
                'unit_price' => $quote['unit_price'],
                'regular_unit_price' => $quote['regular_price'],
                'line_total' => number_format($lineTotal, 2, '.', ''),
                'pricing_source' => $quote['pricing_source'],
                'pricing_rule_id' => $quote['pricing_rule_id'],
                'category_ids' => $item->product->categories->modelKeys(),
                'offer_id' => $quote['offer_id'] ?? null,
                'offer' => $quote['offer'] ?? null,
                'offer_discount' => $quote['offer_discount'] ?? 0,
                'coupon_allowed' => $quote['coupon_allowed'] ?? true,
                'is_sale' => (float) $quote['standard_price'] < (float) $quote['regular_price'],
                'can_purchase' => $productAvailable && $quote['can_purchase'],
                'in_stock' => ! $item->product->manage_stock
                    || $item->product->allow_backorders
                    || (int) ($item->variant?->stock ?? $item->product->stock) >= $item->quantity,
            ];
        })->values();
        $savedAddress = $requiresShipping ? $this->lastShippingAddress($session->customer_id) : null;
        $areaId = $requiresShipping ? $this->shippingZones->matchAddress($session->shipping_address ?: $savedAddress) : null;
        $delivery = $this->shipping->quote($this->carts->shippingLines($session->items, $items), $areaId);
        $items = $items->map(fn (array $item): array => [
            ...$item,
            'shipping_charge' => $delivery['charges'][$item['id']]['total'] ?? 0,
            'shipping_fixed' => $delivery['charges'][$item['id']]['fixed'] ?? 0,
        ]);
        $paymentMethods = $this->settings->checkoutPaymentMethods()
            ->reject(fn (PaymentMethod $method): bool => $this->cod->isCod($method) && ! $this->cod->enabled());
        $eligiblePaymentMethod = $paymentMethods->contains('key', $selectedPaymentMethod)
            ? $selectedPaymentMethod
            : null;
        $storeCreditEnabled = (bool) $this->settings->value('store_credit.enabled', false)
            && (bool) $this->settings->value('store_credit.allow_at_checkout', true)
            && $customer;
        $storeCreditBalance = $storeCreditEnabled
            ? $this->storeCredit->balance($customer, $session->currency)
            : 0.0;
        $promotion = collect(Event::dispatch('ecommerce.checkout.promotions', [
            $items->all(),
            $customer,
            $session->currency,
            $eligiblePaymentMethod,
        ]))->first(fn ($result): bool => is_array($result)
            && ((float) ($result['discount_total'] ?? 0) > 0
                || (float) ($result['shipping_discount'] ?? 0) > 0
                || (float) ($result['cashback_amount'] ?? 0) > 0));
        $promotionDiscount = (float) ($promotion['discount_total'] ?? 0);
        $couponItems = $items->map(function (array $item) use ($promotion): array {
            $promotionAllocation = (float) ($promotion['allocations'][$item['id']] ?? 0);

            return [
                ...$item,
                'line_total' => number_format(max(0, (float) $item['line_total'] - $promotionAllocation), 2, '.', ''),
                'coupon_allowed' => (bool) $item['coupon_allowed']
                    && ($promotionAllocation <= 0 || (bool) ($promotion['allow_coupons'] ?? false)),
            ];
        });
        $couponError = null;
        try {
            $coupon = $this->coupons->calculate($session->coupon_code, $couponItems->all(), $customer, $session->currency, $lockCoupon);
        } catch (ValidationException $exception) {
            if ($strictCoupon) {
                throw $exception;
            }
            $coupon = null;
            $couponError = data_get($exception->errors(), 'coupon.0');
        }
        $discount = $promotionDiscount + (float) ($coupon['discount_total'] ?? 0);
        $items = $items->map(function (array $item) use ($promotion, $coupon): array {
            $promotionAllocation = (float) ($promotion['allocations'][$item['id']] ?? 0);

            return [
                ...$item,
                'promotion_discount' => $promotionAllocation,
                'promotion' => $promotionAllocation > 0 ? [
                    'id' => $promotion['id'],
                    'name' => $promotion['name'],
                    'benefit_type' => $promotion['benefit_type'],
                    'allow_coupons' => (bool) $promotion['allow_coupons'],
                ] : null,
                'coupon_allowed' => (bool) $item['coupon_allowed']
                    && ($promotionAllocation <= 0 || (bool) ($promotion['allow_coupons'] ?? false)),
                'coupon_discount' => (float) ($coupon['allocations'][$item['id']] ?? 0),
            ];
        });
        $shipping = max(0, $delivery['total']
            - (float) ($promotion['shipping_discount'] ?? 0)
            - (float) ($coupon['shipping_discount'] ?? 0));
        $freeShippingMinimum = (float) $this->settings->value('checkout.free_shipping_minimum', 0);
        if ($delivery['status'] === EcommerceShippingCalculator::STATUS_NEEDS_AREA
            || ($freeShippingMinimum > 0 && $subtotal - $discount >= $freeShippingMinimum)) {
            // Free, or not known yet: then the total leaves delivery out until an area is chosen.
            $shipping = 0.0;
        }
        $shipping = round($shipping, 2);
        $shippingShares = OrderShipping::spread($shipping, $items->pluck('shipping_charge', 'id')->all());
        $items = $items->map(fn (array $item): array => [...$item, 'shipping_total' => $shippingShares[$item['id']] ?? 0]);
        $grandTotal = max(0, round($subtotal - $discount + $shipping, 2));
        $cod = $paymentMethods->contains(fn (PaymentMethod $method): bool => $this->cod->isCod($method))
            ? $this->cod->offer(
                $session->items->pluck('product')->filter(),
                $grandTotal,
                $shipping,
                $areaId,
                $customer,
                data_get($session->contact, 'phone'),
            )
            : null;
        $codSelected = $this->cod->isCod($paymentMethods->firstWhere('key', $eligiblePaymentMethod));
        // An advance is paid online when the shop can do that, so nobody has to check a transaction number.
        $advanceMethod = $paymentMethods->first(fn (PaymentMethod $method): bool => $this->onlinePayments->isOnline($method));
        $advanceOnline = $advanceMethod ? $this->onlinePayments->present($advanceMethod) : null;
        $paymentFee = $codSelected ? $cod['fee'] : 0.0;
        $grandTotal = round($grandTotal + $paymentFee, 2);

        return [
            'checkout_token' => $rawToken,
            'session' => [
                'id' => $session->id,
                'source' => $session->source,
                'currency' => $session->currency,
                'customer_id' => $session->customer_id,
                'contact' => $session->contact,
                'saved_address' => $savedAddress,
                'default_country' => $this->checkoutCountry($customer),
                'items' => $items,
                'requires_shipping' => $requiresShipping,
                'delivery' => $this->shipping->present($delivery, $areaId),
                'guest_checkout_allowed' => (bool) $this->settings->value('checkout.allow_guest_checkout', true),
                'login_during_checkout_allowed' => (bool) $this->settings->value('checkout.allow_login_during_checkout', true),
                'account_creation_allowed' => (bool) $this->settings->value('checkout.allow_account_creation', true),
                'payment_methods' => $paymentMethods
                    ->map(fn ($method): array => [
                        'key' => $method->key,
                        'name' => $method->name,
                        'logo' => $method->logo,
                        'type' => data_get($method->configuration, 'type', 'other'),
                        // Filled for methods whose money arrives online: the whole order, or only the advance.
                        'online' => match (true) {
                            $this->onlinePayments->isOnline($method) => $this->onlinePayments->present($method),
                            $this->needsAdvance($method, $cod) => $advanceOnline,
                            default => null,
                        },
                        'instructions' => match (true) {
                            ! $this->needsAdvance($method, $cod) => data_get($method->configuration, 'checkout_instructions'),
                            $advanceOnline !== null => null,
                            default => $this->cod->advanceInstructions(),
                        },
                        'requires_reference' => ($this->needsAdvance($method, $cod) && ! $advanceOnline)
                            || (bool) data_get($method->configuration, 'requires_checkout_reference', false),
                        'cod' => $this->cod->isCod($method) ? $cod : null,
                        'allows_proof' => (bool) data_get($method->configuration, 'allows_checkout_proof', false),
                    ])->values(),
                'store_credit' => [
                    'enabled' => (bool) $storeCreditEnabled,
                    'balance' => number_format($storeCreditBalance, 2, '.', ''),
                    'maximum_applicable' => number_format(min($storeCreditBalance, $grandTotal), 2, '.', ''),
                ],
                'subtotal' => number_format($subtotal, 2, '.', ''),
                'promotion' => $promotion,
                'coupon' => $coupon,
                'applied_coupon_code' => $session->coupon_code,
                'coupon_error' => $couponError,
                'discount_total' => number_format($discount, 2, '.', ''),
                'shipping_total' => number_format($shipping, 2, '.', ''),
                'payment_fee' => number_format($paymentFee, 2, '.', ''),
                'tax_total' => '0.00',
                'grand_total' => number_format($grandTotal, 2, '.', ''),
                'can_place_order' => $items->isNotEmpty()
                    && ! $couponError
                    && ($paymentMethods->contains(fn (PaymentMethod $method): bool => ! $this->cod->isCod($method) || $cod['available']) || $storeCreditBalance + 0.001 >= $grandTotal)
                    && $items->every(fn (array $item): bool => $item['can_purchase'] && $item['in_stock']),
                'expires_at' => $session->expires_at,
            ],
        ];
    }

    public function place(Request $request, array $data): array
    {
        [$session, $rawToken] = $this->resolveSession($request, allowCompleted: true);
        $customer = $this->carts->customer($request);

        if ($session->status === 'completed') {
            $order = EcommerceOrder::query()->where('checkout_session_id', $session->id)->firstOrFail();

            // Pressed twice: the payment page of the order shows what is left to do.
            return [...$this->orderResponse($order), ...(data_get($order->metadata, 'online_payment')
                ? ['payment' => ['path' => $this->onlinePayments->payPath($order), 'redirect_url' => null]]
                : [])];
        }

        if (! $customer && ! $this->settings->value('checkout.allow_guest_checkout', true)) {
            throw ValidationException::withMessages(['customer' => 'Please log in to complete checkout.']);
        }

        $paymentMethod = filled($data['payment_method'] ?? null)
            ? $this->settings->checkoutPaymentMethods()->firstWhere('key', $data['payment_method'])
            : null;
        if (filled($data['payment_method'] ?? null) && ! $paymentMethod) {
            throw ValidationException::withMessages(['payment_method' => 'Select an available payment method.']);
        }
        $paymentType = $paymentMethod
            ? (string) data_get($paymentMethod->configuration, 'type', 'other')
            : null;
        $paysOnline = $this->onlinePayments->isOnline($paymentMethod);
        $requiresPaymentSubmission = $paymentMethod && ! $paysOnline && ($paymentType !== 'cash'
            || filled(data_get($paymentMethod->configuration, 'checkout_instructions'))
            || (bool) data_get($paymentMethod->configuration, 'requires_checkout_reference', false)
            || (bool) data_get($paymentMethod->configuration, 'allows_checkout_proof', false));
        $hasSubmittedPaymentDetails = filled($data['payment_reference'] ?? null)
            || isset($data['payment_proof']);

        $order = DB::transaction(function () use ($session, $request, $rawToken, $data, $customer, $paymentMethod, $paymentType, $requiresPaymentSubmission, $hasSubmittedPaymentDetails, $paysOnline): EcommerceOrder {
            $lockedSession = EcommerceCheckoutSession::query()->lockForUpdate()->findOrFail($session->id);
            if ($lockedSession->status !== 'active') {
                return EcommerceOrder::query()->where('checkout_session_id', $lockedSession->id)->firstOrFail();
            }

            $sessionItems = $lockedSession->items()->get();
            $products = EcommerceProduct::withTrashed()
                ->whereIn('id', $sessionItems->pluck('product_id')->unique())
                ->lockForUpdate()
                ->get()
                ->keyBy('id');
            $variants = EcommerceProductVariant::query()
                ->whereIn('id', $sessionItems->pluck('variant_id')->filter()->unique())
                ->lockForUpdate()
                ->get()
                ->keyBy('id');
            app(EcommerceBundleService::class)->lockComponents($products->where('product_structure', 'bundle'));
            if ($products->contains('product_structure', 'bundle')) {
                app(EcommerceBundleService::class)->assertCheckoutStock($sessionItems, $products, $variants);
            }
            $cartItems = $lockedSession->source === 'cart'
                ? EcommerceCartItem::query()
                    ->whereIn('id', $sessionItems->pluck('cart_item_id')->filter())
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('id')
                : collect();

            $sessionItems->each(function ($item) use ($products, $variants): void {
                $product = $products->get($item->product_id);
                $variant = $item->variant_id ? $variants->get($item->variant_id) : null;

                if (! $product
                    || $product->trashed()
                    || $product->status !== 'published'
                    || $product->visibility !== 'public') {
                    throw ValidationException::withMessages(['items' => 'A selected product is no longer available.']);
                }

                if ($item->variant_id && (! $variant
                    || (int) $variant->product_id !== (int) $product->id
                    || ! $variant->is_active)) {
                    throw ValidationException::withMessages(['items' => "A selected option for {$product->title} is no longer available."]);
                }
            });

            // The area sent with the order decides the charge, whatever the session held before.
            $lockedSession->shipping_address = $data['shipping_address'] ?? null;
            $lockedSession->contact = $data['contact'];
            $summary = $this->summary(
                $lockedSession,
                $request,
                $rawToken,
                true,
                true,
                $paymentMethod?->key,
            )['session'];
            if ($summary['delivery']['status'] === EcommerceShippingCalculator::STATUS_NEEDS_AREA) {
                throw ValidationException::withMessages(['shipping_address.location_id' => 'Choose your delivery area.']);
            }
            if ($summary['delivery']['area_id']) {
                $data['shipping_address'] = [
                    ...($data['shipping_address'] ?? []),
                    ...$this->shippingZones->addressParts($summary['delivery']['area_id']),
                ];
            }
            $codOffer = collect($summary['payment_methods'])->firstWhere('key', $paymentMethod?->key)['cod'] ?? null;
            $totalWithoutFee = round((float) $summary['grand_total'] - (float) $summary['payment_fee'], 2);
            if ($codOffer && ($data['apply_store_credit'] ?? false)
                && (float) data_get($summary, 'store_credit.balance', 0) + 0.001 >= $totalWithoutFee) {
                // Store Credit pays for everything, so nothing is left to collect at the door.
                $codOffer = null;
                $summary['payment_fee'] = '0.00';
                $summary['grand_total'] = number_format($totalWithoutFee, 2, '.', '');
            }
            if ($paymentMethod && $this->cod->isCod($paymentMethod) && ! $this->cod->enabled()) {
                throw ValidationException::withMessages(['payment_method' => 'Select an available payment method.']);
            }
            if ($codOffer && ! $codOffer['available']) {
                throw ValidationException::withMessages([
                    'payment_method' => EcommerceCodService::METHOD_NAME.': '.$this->cod->explain($codOffer['reason'], $summary['currency']),
                ]);
            }
            if (! $summary['can_place_order']) {
                throw ValidationException::withMessages(['items' => 'One or more products cannot be purchased.']);
            }
            if (abs((float) $data['expected_grand_total'] - (float) $summary['grand_total']) > 0.009) {
                throw ValidationException::withMessages([
                    'pricing' => 'The price or discount changed. Review the refreshed checkout total and place the order again.',
                ]);
            }
            if ($summary['requires_shipping'] && empty(data_get($data, 'shipping_address.address'))) {
                throw ValidationException::withMessages(['shipping_address.address' => 'Enter a shipping address.']);
            }
            $applyStoreCredit = (bool) ($data['apply_store_credit'] ?? false);
            if ($applyStoreCredit && (! $customer
                || ! $this->settings->value('store_credit.enabled', false)
                || ! $this->settings->value('store_credit.allow_at_checkout', true))) {
                throw ValidationException::withMessages(['store_credit' => 'Store Credit is not available for this checkout.']);
            }
            $storeCreditAmount = $applyStoreCredit
                ? min((float) data_get($summary, 'store_credit.balance', 0), (float) $summary['grand_total'])
                : 0.0;
            $remainingTotal = round((float) $summary['grand_total'] - $storeCreditAmount, 2);
            if ($remainingTotal > 0.001 && ! $paymentMethod) {
                throw ValidationException::withMessages([
                    'payment_method' => 'Select a payment method for the remaining balance.',
                ]);
            }
            $codAdvance = $codOffer ? min($codOffer['advance'], $remainingTotal) : 0.0;
            $onlineMethod = match (true) {
                $paysOnline && $remainingTotal > 0.001 => $paymentMethod,
                $codAdvance > 0 => $this->onlinePayments->methods()->first(),
                default => null,
            };
            if ($onlineMethod) {
                $this->onlinePayments->ensureAccepts($onlineMethod, $codAdvance > 0 ? $codAdvance : $remainingTotal, $summary['currency']);
            }
            if ($codAdvance > 0 && ! $onlineMethod && blank($data['payment_reference'] ?? null)) {
                throw ValidationException::withMessages([
                    'payment_reference' => 'Enter the transaction number of your advance payment.',
                ]);
            }
            $requiresPaymentSubmission = ($requiresPaymentSubmission || $codAdvance > 0) && ! $onlineMethod;
            $paymentMethodName = $codOffer ? EcommerceCodService::METHOD_NAME : $paymentMethod?->name;

            $order = EcommerceOrder::create([
                'order_number' => 'EC-'.now()->format('Ymd').'-'.Str::upper(Str::random(8)),
                'checkout_session_id' => $lockedSession->id,
                'sales_channel' => EcommerceOrder::SALES_CHANNEL_STOREFRONT,
                'customer_id' => $customer?->id,
                'customer_name' => data_get($data, 'contact.name'),
                'customer_email' => data_get($data, 'contact.email'),
                'customer_phone' => data_get($data, 'contact.phone'),
                'billing_address' => ($data['billing_same_as_shipping'] ?? true)
                    ? data_get($data, 'shipping_address')
                    : ($data['billing_address'] ?? data_get($data, 'shipping_address')),
                'shipping_address' => $summary['requires_shipping'] ? data_get($data, 'shipping_address') : null,
                'currency' => $summary['currency'],
                'subtotal' => $summary['subtotal'],
                'discount_total' => $summary['discount_total'],
                'shipping_total' => $summary['shipping_total'],
                'payment_fee' => $summary['payment_fee'],
                'tax_total' => $summary['tax_total'],
                'grand_total' => $summary['grand_total'],
                // Nothing is confirmed before the online payment arrived.
                'order_status' => $onlineMethod ? 'pending' : $this->orderApproval->initialStatus(
                    $customer,
                    (float) $summary['grand_total'],
                ),
                'payment_status' => 'unpaid',
                'payment_method' => $remainingTotal > 0 ? $paymentMethod?->key : 'store_credit',
                'customer_note' => $data['customer_note'] ?? null,
                'metadata' => [
                    'promotion' => $summary['promotion'],
                    'coupon' => $summary['coupon'],
                    'shipping' => $summary['requires_shipping'] ? [
                        ...array_diff_key($summary['delivery'], ['enabled' => true, 'status' => true]),
                        'paid_to_sellers' => $this->shipping->sellersReceiveCharges(),
                    ] : null,
                    'payment_method_name' => $remainingTotal > 0 ? $paymentMethodName : 'Store Credit',
                    'payment_method_type' => $remainingTotal > 0 ? $paymentType : 'store_credit',
                    ...($codOffer ? ['cod' => [
                        'fee' => (float) $summary['payment_fee'],
                        'fee_type' => $this->settings->value('cod.fee_type'),
                        'advance' => $codAdvance,
                    ]] : []),
                    ...($onlineMethod ? ['online_payment' => ['gateway' => $onlineMethod->key]] : []),
                    'store_credit_applied' => number_format($storeCreditAmount, 2, '.', ''),
                    'payment_submission' => $remainingTotal > 0 && $requiresPaymentSubmission ? [
                        'status' => $hasSubmittedPaymentDetails
                            ? 'pending_review'
                            : 'awaiting_payment',
                        'reference' => $data['payment_reference'] ?? null,
                        'note' => $data['payment_note'] ?? null,
                        'submitted_at' => $hasSubmittedPaymentDetails
                                ? now()->toIso8601String()
                                : null,
                    ] : null,
                ],
                'placed_at' => now(),
            ]);

            $summaryItems = collect($summary['items'])->keyBy('id');
            $sessionItems->each(
                function ($item) use ($order, $summaryItems, $lockedSession, $products, $variants, $cartItems, $request): void {
                    $summaryItem = $summaryItems->get($item->id);
                    $product = $products->get($item->product_id);
                    $variant = $item->variant_id ? $variants->get($item->variant_id) : null;
                    $product->refresh();
                    $variant?->refresh();
                    if ($product->product_structure === 'bundle') {
                        $product->unsetRelation('bundle');
                        app(EcommerceBundleService::class)->prepare($product, $item->configuration ?? [], true);
                    }
                    $available = (int) ($variant?->stock ?? $product->stock);

                    $this->carts->validateQuantity($product, $variant, $item->quantity);

                    if ($product->manage_stock && ! $product->allow_backorders && $available < $item->quantity) {
                        throw ValidationException::withMessages(['items' => "{$product->title} no longer has enough stock."]);
                    }
                    $orderItem = $order->items()->create([
                        'product_id' => $product->id,
                        'variant_id' => $variant?->id,
                        'product_name' => $product->title,
                        'sku' => $variant?->sku ?: $product->sku,
                        'variant_snapshot' => $variant?->combination,
                        'quantity' => $item->quantity,
                        'regular_unit_price' => $summaryItem['regular_unit_price'],
                        'unit_price' => $summaryItem['unit_price'],
                        'line_total' => number_format(
                            (float) $summaryItem['line_total']
                                - (float) data_get($summaryItem, 'promotion_discount', 0)
                                - (float) data_get($summaryItem, 'coupon_discount', 0),
                            2,
                            '.',
                            '',
                        ),
                        'discount_total' => number_format(
                            (float) data_get($summaryItem, 'promotion_discount', 0)
                                + (float) data_get($summaryItem, 'coupon_discount', 0),
                            2,
                            '.',
                            '',
                        ),
                        'shipping_total' => number_format((float) $summaryItem['shipping_total'], 2, '.', ''),
                        'pricing_source' => $summaryItem['pricing_source'],
                        'pricing_rule_id' => $summaryItem['pricing_rule_id'],
                        'pricing_snapshot' => $summaryItem,
                        ...$this->orderPolicies->snapshot($product),
                    ]);

                    if ($product->manage_stock) {
                        $this->inventory->reserve(
                            $order,
                            $product,
                            $variant,
                            $item->quantity,
                            'storefront',
                            $request->user()?->id,
                            $orderItem->id,
                        );
                    }

                    if ($lockedSession->source === 'cart' && $item->cart_item_id) {
                        $cartItem = $cartItems->get($item->cart_item_id);
                        if ($cartItem) {
                            $cartItem->quantity > $item->quantity
                                ? $cartItem->decrement('quantity', $item->quantity)
                                : $cartItem->delete();
                        }
                    }
                },
            );

            Event::dispatch('ecommerce.order.placed', [$order]);

            $lockedSession->update([
                'status' => 'completed',
                'contact' => $data['contact'],
                'billing_address' => $order->billing_address,
                'shipping_address' => $order->shipping_address,
                'payment_method' => $remainingTotal > 0 ? $paymentMethod?->key : 'store_credit',
                'customer_note' => $data['customer_note'] ?? null,
            ]);

            if ($summary['coupon']) {
                $this->coupons->consume($order, $summary['coupon']);
            }

            if ($lockedSession->cart_id) {
                // The coupon was used by this order, so the cart starts the next one without it.
                $lockedSession->cart()->update(['last_activity_at' => now(), 'coupon_code' => null]);
            }

            $invoice = $this->billing->createInvoiceForOrder($order);

            if ($storeCreditAmount > 0 && $customer) {
                $creditTransaction = $this->storeCredit->debit(
                    $customer,
                    $storeCreditAmount,
                    $order->currency,
                    "ecommerce-checkout:{$lockedSession->id}",
                    $order,
                    "Used for order {$order->order_number}",
                    ['checkout_session_id' => $lockedSession->id],
                );
                $this->invoices->recordPayment($invoice, [
                    'amount' => $storeCreditAmount,
                    'method' => 'store_credit',
                    'method_info' => 'Customer Store Credit',
                    'module_key' => 'ecommerce',
                    'customer_id' => $customer->id,
                    'status' => 'completed',
                    'paid_at' => now(),
                    'meta' => [
                        'source' => 'storefront_checkout',
                        'store_credit_transaction_id' => $creditTransaction->id,
                    ],
                ]);
                $this->billing->syncOrderPaymentStatus($invoice->refresh());
            }

            if (($data['payment_proof'] ?? null) instanceof UploadedFile) {
                $this->attachments->storeUploadedFile(
                    source: $order,
                    file: $data['payment_proof'],
                    directory: 'ecommerce/orders/'.$order->id.'/payment-proofs',
                    context: [
                        'customer_id' => $order->customer_id,
                        'module_key' => 'ecommerce',
                        'title' => 'Payment proof',
                        'status' => 'pending_verification',
                        'uploaded_by' => $request->user()?->id,
                    ],
                    disk: 'local',
                );
            }

            return $order;
        });

        $this->lifecycle->recordInitial($order);
        if (data_get($order->metadata, 'payment_submission.submitted_at')) {
            $this->activities->payment(
                $order,
                'payment_submitted',
                'Payment details submitted',
                'Payment details were submitted with the order and are waiting for verification.',
                $request->user()?->id,
                'storefront',
            );
        }
        if ($gateway = data_get($order->metadata, 'online_payment.gateway')) {
            // Customer and staff hear about the order when it is paid.
            return [...$this->orderResponse($order), 'payment' => $this->startOnlinePayment($order, $gateway)];
        }
        $this->notifier->orderPlaced($order);
        if (data_get($order->metadata, 'payment_submission.submitted_at')) {
            $this->notifier->paymentSubmitted($order);
        }

        return $this->orderResponse($order);
    }

    public function applyCoupon(Request $request, ?string $code, ?string $paymentMethod = null): array
    {
        return DB::transaction(function () use ($request, $code, $paymentMethod): array {
            [$session, $token] = $this->resolveSession($request);
            $session = EcommerceCheckoutSession::query()->lockForUpdate()->findOrFail($session->id);
            $session->coupon_code = filled($code) ? strtoupper(trim($code)) : null;
            $summary = $this->summary($session, $request, $token, selectedPaymentMethod: $paymentMethod);
            $session->save();

            return $summary;
        });
    }

    /** Remembers the delivery area on the session and reprices the checkout for it. */
    public function chooseArea(Request $request, int $locationId, ?string $paymentMethod): array
    {
        [$session, $token] = $this->resolveSession($request);
        $session->update(['shipping_address' => ['location_id' => $locationId]]);

        return $this->summary($session, $request, $token, strictCoupon: false, selectedPaymentMethod: $paymentMethod);
    }

    /** The order exists from here on, so a gateway that does not answer only sends the customer to the payment page. */
    private function startOnlinePayment(EcommerceOrder $order, string $gateway): array
    {
        try {
            $url = $this->onlinePayments->start($order, $gateway);
        } catch (GatewayException|ValidationException) {
            $url = null;
        }

        return ['path' => $this->onlinePayments->payPath($order), 'redirect_url' => $url];
    }

    private function needsAdvance(PaymentMethod $method, ?array $cod): bool
    {
        return $this->cod->isCod($method) && ($cod['advance'] ?? 0) > 0;
    }

    private function checkoutCountry(?Customer $customer): string
    {
        $country = trim((string) ($customer?->present_country ?: $customer?->country));
        if ($country !== '') {
            return $country;
        }

        if ($customer?->present_country_id) {
            $country = Location::query()
                ->whereKey($customer->present_country_id)
                ->where('type', Location::TYPE_COUNTRY)
                ->where('status', true)
                ->value('name');
            if (filled($country)) {
                return (string) $country;
            }
        }

        $code = strtoupper(trim((string) data_get(
            site_settings('site_settings', [], null, true),
            'default_country',
            '',
        )));
        if ($code === '') {
            return '';
        }

        return (string) (Location::query()
            ->where('type', Location::TYPE_COUNTRY)
            ->where('status', true)
            ->where('country_code', $code)
            ->value('name') ?? '');
    }

    private function resolveSession(Request $request, bool $allowCompleted = false): array
    {
        $rawToken = trim((string) $request->header('X-Checkout-Token'));
        abort_if($rawToken === '', 404);

        $session = EcommerceCheckoutSession::query()
            ->where('token_hash', hash('sha256', $rawToken))
            ->when(
                $allowCompleted,
                fn ($query) => $query->where(fn ($statuses) => $statuses
                    ->where('status', 'completed')
                    ->orWhere(fn ($active) => $active
                        ->where('status', 'active')
                        ->where('expires_at', '>', now()))),
                fn ($query) => $query->where('status', 'active')->where('expires_at', '>', now()),
            )
            ->firstOrFail();
        $customer = $this->carts->customer($request);
        abort_if($session->customer_id && (int) $session->customer_id !== (int) $customer?->id, 404);

        if ($session->status === 'active' && $customer && ! $session->customer_id) {
            $session->forceFill([
                'customer_id' => $customer->id,
                'contact' => $session->contact ?: [
                    'name' => $customer->name,
                    'email' => $customer->email,
                    'phone' => $customer->phone,
                ],
            ])->save();
        }

        return [$session, $rawToken];
    }

    /** The delivery address of the customer's latest order, so a returning buyer doesn't type it again. */
    private function lastShippingAddress(?int $customerId): ?array
    {
        if (! $customerId) {
            return null;
        }

        $address = EcommerceOrder::query()
            ->where('customer_id', $customerId)
            ->whereNotNull('shipping_address')
            ->latest('id')
            ->value('shipping_address');
        $address = is_string($address) ? json_decode($address, true) : $address;

        return is_array($address) && filled($address['address'] ?? null)
            ? array_intersect_key($address, array_flip(['address', 'area', 'city', 'state', 'postal_code', 'country', 'location_id']))
            : null;
    }

    private function orderResponse(EcommerceOrder $order): array
    {
        $invoice = $order->invoices()
            ->whereNotIn('status', ['cancelled', 'void'])
            ->first();

        return [
            'order' => [
                'id' => $order->id,
                'order_number' => $order->order_number,
                'customer_id' => $order->customer_id,
                'sales_channel' => $order->sales_channel,
                'order_status' => $order->order_status,
                'payment_status' => $order->payment_status,
                'payment_method' => $order->payment_method,
                'payment_method_name' => data_get($order->metadata, 'payment_method_name'),
                'payment_submission' => data_get($order->metadata, 'payment_submission'),
                'grand_total' => $order->grand_total,
                'currency' => $order->currency,
                'invoice' => $invoice ? [
                    'id' => $invoice->id,
                    'invoice_no' => $invoice->invoice_no,
                    'payment_status' => $invoice->payment_status,
                    'due_amount' => $invoice->due_amount,
                ] : null,
            ],
        ];
    }
}
