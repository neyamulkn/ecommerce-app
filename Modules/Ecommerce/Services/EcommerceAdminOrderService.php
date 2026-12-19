<?php

namespace Modules\Ecommerce\Services;

use App\Models\Customer;
use App\Models\Location;
use App\Models\PaymentMethod;
use App\Models\User;
use App\Services\CurrencyService;
use App\Services\Invoice\InvoiceManager;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceProductVariant;

class EcommerceAdminOrderService
{
    public function __construct(
        private readonly EcommercePriceResolver $prices,
        private readonly EcommerceOrderBillingService $billing,
        private readonly EcommerceOrderLifecycleService $lifecycle,
        private readonly EcommerceOrderActivityService $activities,
        private readonly EcommerceOrderNotifier $notifier,
        private readonly EcommerceInventoryService $inventory,
        private readonly EcommerceOrderPolicyService $orderPolicies,
        private readonly InvoiceManager $invoices,
        private readonly CurrencyService $currencies,
        private readonly EcommerceShippingCalculator $shipping,
        private readonly EcommerceShippingZoneService $shippingZones,
        private readonly EcommerceCodService $cod,
    ) {}

    public function options(bool $includeStaffAssignment = false): array
    {
        $countryCode = strtoupper((string) data_get(
            site_settings('site_settings', [], null, true),
            'default_country',
            'BD',
        ));
        $defaultCountry = Location::query()
            ->select(['id', 'name', 'country_code'])
            ->where('type', Location::TYPE_COUNTRY)
            ->where('status', true)
            ->where('country_code', $countryCode)
            ->first();

        return [
            'currency' => $this->currencies->defaultCode(),
            'default_country' => $defaultCountry?->only(['id', 'name', 'country_code']),
            'cod_available' => $this->cod->method() !== null,
            'has_multiple_staff' => $includeStaffAssignment
                && User::query()
                    ->where('status', 'active')
                    ->limit(2)
                    ->pluck('id')
                    ->count() > 1,
            'sources' => collect(EcommerceOrder::ORDER_SOURCES)->map(fn (string $source): array => [
                'value' => $source,
                'label' => Str::headline($source),
            ])->all(),
        ];
    }

    public function customers(string $search): array
    {
        return Customer::query()
            ->select([
                'id', 'customer_code', 'name', 'email', 'phone',
                'present_address', 'present_area', 'present_city', 'present_district',
                'present_state', 'present_postal_code', 'present_country',
                'address', 'city', 'state', 'zip_code', 'country',
            ])
            ->where('status', 'active')
            ->when($search !== '', fn ($query) => $query->where(fn ($nested) => $nested
                ->where('name', 'like', '%'.$search.'%')
                ->orWhere('phone', 'like', '%'.$search.'%')
                ->orWhere('email', 'like', '%'.$search.'%')
                ->orWhere('customer_code', 'like', '%'.$search.'%')))
            ->latest('id')
            ->limit(20)
            ->get()
            ->map(fn (Customer $customer): array => $this->customerData($customer))
            ->all();
    }

    public function products(Request $request, string $search, ?int $customerId): array
    {
        $customer = $customerId ? Customer::query()->find($customerId) : null;
        $pricingRequest = $customer ? $request : $this->guestPricingRequest($request);
        $products = EcommerceProduct::query()
            ->select([
                'id', 'title', 'sku', 'barcode', 'product_type', 'regular_price', 'sale_price',
                'stock', 'manage_stock', 'allow_backorders', 'minimum_order_quantity',
                'maximum_order_quantity', 'thumbnail_media_id', 'shipping_type', 'shipping_cost',
                'variation_attributes', 'extensions', 'status',
            ])
            ->where('status', 'published')
            ->where('product_structure', '!=', 'bundle')
            ->when($search !== '', fn ($query) => $query->where(fn ($nested) => $nested
                ->where('title', 'like', '%'.$search.'%')
                ->orWhere('sku', 'like', '%'.$search.'%')
                ->orWhere('barcode', 'like', '%'.$search.'%')
                ->orWhereHas('variants', fn ($variants) => $variants
                    ->where('is_active', true)
                    ->where(fn ($match) => $match
                        ->where('sku', 'like', '%'.$search.'%')
                        ->orWhere('barcode', 'like', '%'.$search.'%')))))
            ->with([
                'categories:id,name,slug,parent_id',
                'thumbnailMedia:id,storage_profile_id,disk,path,thumbnail_path',
                'variants' => fn ($query) => $query
                    ->where('is_active', true)
                    ->select([
                        'id', 'product_id', 'combination', 'sku', 'barcode', 'regular_price',
                        'sale_price', 'stock', 'image_media_id', 'is_active', 'sort_order',
                    ])
                    ->with('imageMedia:id,storage_profile_id,disk,path,thumbnail_path'),
            ])
            ->latest('id')
            ->limit(15)
            ->get();

        $this->prices->attachExtensions($products, $pricingRequest, true, $customer);

        return $products->flatMap(function (EcommerceProduct $product): Collection {
            $variants = $product->variants->isNotEmpty() ? $product->variants : collect([null]);

            return $variants->map(function (?EcommerceProductVariant $variant) use ($product): array {
                $quote = $this->prices->quoteAttached($product, 1, $variant);

                return [
                    'line_key' => $product->id.':'.($variant?->id ?: 0),
                    'product_id' => $product->id,
                    'variant_id' => $variant?->id,
                    'title' => $product->title,
                    'variant' => $variant?->combination,
                    'sku' => $variant?->sku ?: $product->sku,
                    'barcode' => $variant?->barcode ?: $product->barcode,
                    'image' => $variant?->image ?: $product->feature_image,
                    'unit_price' => $quote['unit_price'],
                    'regular_price' => $quote['regular_price'],
                    'pricing_source' => $quote['pricing_source'],
                    'stock' => (int) ($variant?->stock ?? $product->stock),
                    'manage_stock' => (bool) $product->manage_stock,
                    'allow_backorders' => (bool) $product->allow_backorders,
                    'minimum_quantity' => max(1, (int) $product->minimum_order_quantity),
                    'maximum_quantity' => $product->maximum_order_quantity
                        ? (int) $product->maximum_order_quantity
                        : null,
                    'requires_shipping' => $product->product_type === 'physical',
                ];
            });
        })->take(40)->values()->all();
    }

    public function quote(Request $request, array $data): array
    {
        $quote = $this->buildQuote($request, $data, false);
        unset($quote['customer']);
        $quote['items'] = collect($quote['items'])->map(fn (array $line): array => collect($line)
            ->except(['product', 'variant_model'])
            ->all())->all();

        return $quote;
    }

    public function create(Request $request, array $data, ?int $createdBy): EcommerceOrder
    {
        $order = DB::transaction(function () use ($request, $data, $createdBy): EcommerceOrder {
            $quote = $this->buildQuote($request, $data, true);
            $customer = $quote['customer'];
            $customerSnapshot = $customer
                ? ['name' => $customer->name, 'email' => $customer->email, 'phone' => $customer->phone]
                : $data['walk_in_customer'];
            $paymentMode = $data['payment_mode'];
            $isCod = $paymentMode === EcommerceOrder::PAYMENT_MODE_CASH_ON_DELIVERY;
            $paymentMethod = $this->resolvePaymentMethod($paymentMode, $data['payment_method'] ?? null);
            $shippingAddress = $data['shipping_address'] ?? $this->customerAddress($customer);

            if ($quote['requires_shipping'] && blank(data_get($shippingAddress, 'address'))) {
                throw ValidationException::withMessages([
                    'shipping_address.address' => 'Enter a shipping address for this order.',
                ]);
            }

            $receivedAmount = $paymentMode === EcommerceOrder::PAYMENT_MODE_RECORD
                ? round((float) $data['received_amount'], 2)
                : 0.0;
            if ($receivedAmount > (float) $quote['grand_total']) {
                throw ValidationException::withMessages([
                    'received_amount' => 'Received amount cannot be greater than the order total.',
                ]);
            }

            $order = EcommerceOrder::query()->create([
                'order_number' => 'EC-'.now()->format('Ymd').'-'.Str::upper(Str::random(8)),
                'sales_channel' => EcommerceOrder::SALES_CHANNEL_ADMIN,
                'order_source' => $data['order_source'],
                'customer_id' => $customer?->id,
                'customer_name' => $customerSnapshot['name'],
                'customer_email' => $customerSnapshot['email'] ?? null,
                'customer_phone' => $customerSnapshot['phone'] ?? null,
                'billing_address' => $shippingAddress,
                'shipping_address' => $quote['requires_shipping'] ? $shippingAddress : null,
                'currency' => $quote['currency'],
                'subtotal' => $quote['subtotal'],
                'discount_total' => $quote['discount_total'],
                'shipping_total' => $quote['shipping_total'],
                'payment_fee' => $quote['payment_fee'],
                'tax_total' => $quote['tax_total'],
                'grand_total' => $quote['grand_total'],
                'order_status' => ($data['create_confirmed'] ?? false) ? 'confirmed' : 'pending',
                'payment_status' => 'unpaid',
                'payment_method' => $paymentMethod?->key,
                'customer_note' => $data['customer_note'] ?? null,
                'metadata' => [
                    'payment_method_name' => $isCod ? EcommerceCodService::METHOD_NAME : ($paymentMethod?->name ?: 'Pay later'),
                    ...($isCod ? ['cod' => [
                        'fee' => (float) $quote['payment_fee'],
                        'fee_type' => filled($data['payment_fee'] ?? null) ? 'fixed' : $this->cod->feeType(),
                        'advance' => 0,
                    ]] : []),
                    'payment_method_type' => $paymentMethod
                        ? data_get($paymentMethod->configuration, 'type', 'other')
                        : null,
                    'payment_mode' => $paymentMode,
                    'order_source' => $data['order_source'],
                    'manual_discount' => [
                        'type' => $data['discount_type'],
                        'value' => (float) $data['discount_value'],
                        'amount' => $quote['manual_discount'],
                    ],
                    'fulfilment' => ['courier' => $data['courier'] ?? null],
                    'internal_note' => $data['internal_note'] ?? null,
                    'created_by' => $createdBy,
                    'customer_mode' => $data['customer_mode'],
                ],
                'placed_at' => now(),
            ]);

            foreach ($quote['items'] as $line) {
                $product = $line['product'];
                $variant = $line['variant_model'];
                $orderItem = $order->items()->create([
                    'product_id' => $product->id,
                    'variant_id' => $variant?->id,
                    'product_name' => $product->title,
                    'sku' => $variant?->sku ?: $product->sku,
                    'variant_snapshot' => $variant?->combination,
                    'quantity' => $line['quantity'],
                    'regular_unit_price' => $line['regular_unit_price'],
                    'unit_price' => $line['unit_price'],
                    'line_total' => $line['line_total'],
                    'discount_total' => $line['discount_total'],
                    'pricing_source' => $line['pricing_source'],
                    'pricing_rule_id' => $line['pricing_rule_id'],
                    'pricing_snapshot' => [
                        'image' => $line['image'],
                        'standard_price' => $line['standard_price'],
                        'minimum_quantity' => $line['minimum_quantity'],
                        'offer_discount' => $line['offer_discount'],
                        'offer' => $line['offer'],
                    ],
                    ...$this->orderPolicies->snapshot($product),
                ]);

                if ($product->manage_stock) {
                    $this->inventory->reserve(
                        $order,
                        $product,
                        $variant,
                        $line['quantity'],
                        'admin',
                        $createdBy,
                        $orderItem->id,
                    );
                }
            }

            $invoice = $this->billing->createInvoiceForOrder($order, $createdBy);
            if ($receivedAmount > 0) {
                $this->invoices->recordPayment($invoice, [
                    'amount' => $receivedAmount,
                    'method' => $paymentMethod->key,
                    'method_info' => $data['payment_details'] ?? null,
                    'reference_no' => $data['payment_reference'] ?? null,
                    'received_by' => $createdBy,
                    'note' => $data['payment_note'] ?? null,
                    'meta' => ['source' => 'admin_order_creation'],
                ]);
            }

            Event::dispatch('ecommerce.order.placed', [$order]);

            return $order->refresh();
        });

        $this->lifecycle->recordInitial($order, 'admin', $createdBy);
        if (($data['payment_mode'] ?? null) === EcommerceOrder::PAYMENT_MODE_RECORD
            && (float) $data['received_amount'] > 0) {
            $this->activities->payment(
                $order,
                'payment_received',
                'Payment received',
                'A payment was recorded while the order was created.',
                $createdBy,
                'admin',
            );
        }
        $this->notifier->orderPlaced($order);

        return $order->refresh();
    }

    private function resolvePaymentMethod(string $paymentMode, ?string $selectedMethod): ?PaymentMethod
    {
        if ($paymentMode === EcommerceOrder::PAYMENT_MODE_PAY_LATER) {
            return null;
        }

        $paymentMethod = $paymentMode === EcommerceOrder::PAYMENT_MODE_CASH_ON_DELIVERY
            ? $this->cod->method()
            : PaymentMethod::query()
                ->where('key', $selectedMethod)
                ->where('is_active', true)
                ->availableFor('receive')
                ->first();

        if (! $paymentMethod) {
            throw ValidationException::withMessages([
                'payment_method' => $paymentMode === EcommerceOrder::PAYMENT_MODE_CASH_ON_DELIVERY
                    ? 'Cash on delivery is not available. Enable it in Payment Methods first.'
                    : 'Select an available payment method.',
            ]);
        }

        if ($paymentMode === EcommerceOrder::PAYMENT_MODE_RECORD
            && $paymentMethod->key === EcommerceOrder::CASH_ON_DELIVERY_METHOD) {
            throw ValidationException::withMessages([
                'payment_method' => 'Cash on delivery cannot be recorded as an immediate payment.',
            ]);
        }

        return $paymentMethod;
    }

    private function buildQuote(Request $request, array $data, bool $lock): array
    {
        $customer = ($data['customer_mode'] ?? 'existing') === 'existing'
            ? Customer::query()->findOrFail($data['customer_id'])
            : null;
        $inputLines = collect($data['items'])
            ->groupBy(fn (array $line): string => $line['product_id'].':'.($line['variant_id'] ?? 0))
            ->map(fn (Collection $group): array => [
                'product_id' => (int) $group->first()['product_id'],
                'variant_id' => $group->first()['variant_id'] ?? null,
                'quantity' => $group->sum(fn (array $line): int => (int) $line['quantity']),
            ])->values();

        $productQuery = EcommerceProduct::query()
            ->whereIn('id', $inputLines->pluck('product_id')->unique())
            ->where('status', 'published')
            ->with([
                'categories:id,name,slug,parent_id',
                'thumbnailMedia:id,storage_profile_id,disk,path,thumbnail_path',
            ]);
        if ($lock) {
            $productQuery->lockForUpdate();
        }
        $products = $productQuery->get()->keyBy('id');

        $variantQuery = EcommerceProductVariant::query()
            ->whereIn('id', $inputLines->pluck('variant_id')->filter()->unique())
            ->with('imageMedia:id,storage_profile_id,disk,path,thumbnail_path');
        if ($lock) {
            $variantQuery->lockForUpdate();
        }
        $variants = $variantQuery->get()->keyBy('id');
        $selectedVariants = $variants
            ->filter(fn ($variant): bool => (bool) $variant->is_active)
            ->groupBy('product_id');
        $products->each(fn (EcommerceProduct $product) => $product->setRelation(
            'variants',
            $selectedVariants->get($product->id, collect()),
        ));
        $pricingRequest = $customer ? $request : $this->guestPricingRequest($request);
        $this->prices->attachExtensions($products->values(), $pricingRequest, true, $customer);
        $resolved = $this->resolveLines($inputLines, $products, $variants);

        $regularSubtotal = round($resolved->sum(
            fn (array $line): float => (float) $line['regular_unit_price'] * $line['quantity'],
        ), 2);
        $subtotal = round($resolved->sum(fn (array $line): float => (float) $line['line_total']), 2);
        $discountValue = (float) $data['discount_value'];
        $manualDiscount = $data['discount_type'] === 'percentage'
            ? round($subtotal * min(100, $discountValue) / 100, 2)
            : round($discountValue, 2);
        if ($manualDiscount > $subtotal) {
            throw ValidationException::withMessages([
                'discount_value' => 'Discount cannot be greater than the product subtotal.',
            ]);
        }

        $shipping = round((float) $data['shipping_total'], 2);
        $tax = round((float) ($data['tax_total'] ?? 0), 2);
        $grandTotal = round($subtotal - $manualDiscount + $shipping + $tax, 2);
        $isCod = ($data['payment_mode'] ?? null) === EcommerceOrder::PAYMENT_MODE_CASH_ON_DELIVERY;
        $suggestedFee = $isCod ? $this->cod->feeFor($grandTotal) : 0.0;
        // Staff may type another charge, or 0 to waive it.
        $paymentFee = $isCod && filled($data['payment_fee'] ?? null) ? round((float) $data['payment_fee'], 2) : $suggestedFee;
        $grandTotal = round($grandTotal + $paymentFee, 2);

        return [
            ...$this->quoteData(
                $customer, $resolved, $regularSubtotal, $subtotal, $manualDiscount,
                $shipping, $tax, $grandTotal, (float) ($data['received_amount'] ?? 0),
            ),
            'payment_fee' => number_format($paymentFee, 2, '.', ''),
            'suggested_payment_fee' => number_format($suggestedFee, 2, '.', ''),
            'suggested_shipping' => $this->suggestedShipping($resolved, $data['shipping_address'] ?? null),
        ];
    }

    /** What the shipping zones would charge for this order; staff may use it or type another amount. */
    private function suggestedShipping(Collection $lines, ?array $address): ?string
    {
        $quote = $this->shipping->quote($lines->map(fn (array $line): array => [
            'id' => $line['line_key'],
            'product' => $line['product'],
            'variant' => $line['variant_model'],
            'quantity' => $line['quantity'],
            'line_total' => $line['line_total'],
        ]), $this->shippingZones->matchAddress($address));

        return $quote['status'] === EcommerceShippingCalculator::STATUS_READY
            ? number_format($quote['total'], 2, '.', '')
            : null;
    }

    private function resolveLines(Collection $inputLines, Collection $products, Collection $variants): Collection
    {
        return $inputLines->map(function (array $line) use ($products, $variants): array {
            $product = $products->get($line['product_id']);
            $variant = $line['variant_id'] ? $variants->get($line['variant_id']) : null;

            $this->validateProductSelection($product, $variant);
            $quantity = (int) $line['quantity'];
            $this->validateQuantity($product, $variant, $quantity);
            $quote = $this->prices->quoteAttached($product, $quantity, $variant);
            if (! $quote['can_purchase']) {
                throw ValidationException::withMessages([
                    'items' => $product->title.' is not available for this customer.',
                ]);
            }

            return $this->lineData($product, $variant, $quantity, $quote);
        });
    }

    private function validateProductSelection(
        ?EcommerceProduct $product,
        ?EcommerceProductVariant $variant,
    ): void {
        if (! $product) {
            throw ValidationException::withMessages(['items' => 'A selected product is no longer available.']);
        }
        if ($product->product_structure === 'bundle') {
            throw ValidationException::withMessages(['items' => 'Bundle products must be purchased through the storefront component selector.']);
        }
        if (! empty($product->variation_attributes) && ! $variant) {
            throw ValidationException::withMessages(['items' => 'Select a valid option for '.$product->title.'.']);
        }
        if ($variant && ((int) $variant->product_id !== (int) $product->id || ! $variant->is_active)) {
            throw ValidationException::withMessages(['items' => 'A selected option for '.$product->title.' is unavailable.']);
        }
    }

    private function validateQuantity(EcommerceProduct $product, ?EcommerceProductVariant $variant, int $quantity): void
    {
        $minimum = max(1, (int) $product->minimum_order_quantity);
        $maximum = $product->maximum_order_quantity ? (int) $product->maximum_order_quantity : null;
        $available = (int) ($variant?->stock ?? $product->stock);
        if ($quantity < $minimum || ($maximum && $quantity > $maximum)) {
            throw ValidationException::withMessages(['items' => $product->title.' quantity is outside its allowed range.']);
        }
        if ($product->manage_stock && ! $product->allow_backorders && $quantity > $available) {
            throw ValidationException::withMessages(['items' => 'Only '.$available.' units of '.$product->title.' are available.']);
        }
    }

    private function lineData(
        EcommerceProduct $product,
        ?EcommerceProductVariant $variant,
        int $quantity,
        array $quote,
    ): array {
        $regular = (float) $quote['regular_price'];
        $unit = (float) $quote['unit_price'];
        $standard = (float) $quote['standard_price'];

        return [
            'line_key' => $product->id.':'.($variant?->id ?: 0),
            'product_id' => $product->id,
            'variant_id' => $variant?->id,
            'title' => $product->title,
            'variant' => $variant?->combination,
            'sku' => $variant?->sku ?: $product->sku,
            'image' => $variant?->image ?: $product->feature_image,
            'quantity' => $quantity,
            'regular_unit_price' => number_format($regular, 2, '.', ''),
            'standard_price' => $quote['standard_price'],
            'unit_price' => number_format($unit, 2, '.', ''),
            'line_total' => number_format($unit * $quantity, 2, '.', ''),
            'discount_total' => '0.00',
            'pricing_source' => $quote['pricing_source'],
            'pricing_rule_id' => $quote['pricing_rule_id'],
            'minimum_quantity' => $quote['minimum_quantity'],
            'offer_discount' => number_format(max(0, ($standard - $unit) * $quantity), 2, '.', ''),
            'offer' => $quote['offer'],
            'product' => $product,
            'variant_model' => $variant,
            'requires_shipping' => $product->product_type === 'physical',
        ];
    }

    private function quoteData(
        ?Customer $customer,
        Collection $items,
        float $regularSubtotal,
        float $subtotal,
        float $manualDiscount,
        float $shipping,
        float $tax,
        float $grandTotal,
        float $receivedAmount,
    ): array {
        return [
            'customer' => $customer,
            'currency' => $this->currencies->defaultCode(),
            'items' => $items->all(),
            'regular_subtotal' => number_format($regularSubtotal, 2, '.', ''),
            'subtotal' => number_format($subtotal, 2, '.', ''),
            'pricing_discount' => number_format(max(0, $regularSubtotal - $subtotal), 2, '.', ''),
            'manual_discount' => number_format($manualDiscount, 2, '.', ''),
            'discount_total' => number_format($manualDiscount, 2, '.', ''),
            'shipping_total' => number_format($shipping, 2, '.', ''),
            'tax_total' => number_format($tax, 2, '.', ''),
            'grand_total' => number_format($grandTotal, 2, '.', ''),
            'received_amount' => number_format($receivedAmount, 2, '.', ''),
            'due_amount' => number_format(max(0, $grandTotal - $receivedAmount), 2, '.', ''),
            'payment_status' => $receivedAmount <= 0
                ? 'unpaid'
                : ($receivedAmount >= $grandTotal ? 'paid' : 'partial'),
            'requires_shipping' => $items->contains('requires_shipping', true),
        ];
    }

    private function customerData(Customer $customer): array
    {
        return [
            'id' => $customer->id,
            'customer_code' => $customer->customer_code,
            'name' => $customer->name,
            'email' => $customer->email,
            'phone' => $customer->phone,
            'shipping_address' => $this->customerAddress($customer),
        ];
    }

    private function customerAddress(?Customer $customer): array
    {
        return [
            'country_id' => $customer?->present_country_id,
            'country' => $customer?->present_country ?: $customer?->country,
            'state' => $customer?->present_state ?: $customer?->state,
            'city' => $customer?->present_city ?: $customer?->city,
            'postal_code' => $customer?->present_postal_code ?: $customer?->zip_code,
            'address' => $customer?->present_address ?: $customer?->address,
            'area' => $customer?->present_area,
            'district' => $customer?->present_district,
        ];
    }

    private function guestPricingRequest(Request $request): Request
    {
        $guestRequest = clone $request;
        $guestRequest->setUserResolver(fn (?string $guard = null) => null);

        return $guestRequest;
    }
}
