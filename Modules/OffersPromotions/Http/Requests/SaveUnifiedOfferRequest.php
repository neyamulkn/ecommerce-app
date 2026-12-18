<?php

namespace Modules\OffersPromotions\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;
use Modules\OffersPromotions\Services\OfferBenefitRegistry;
use Modules\OffersPromotions\Services\SellerOfferAvailability;
use Throwable;

class SaveUnifiedOfferRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $offer = $this->route('offer');
        $registry = app(OfferBenefitRegistry::class);
        $benefit = (string) $this->input('benefit_type', 'percentage_discount');
        $pricingMode = $registry->pricingMode($benefit);
        $requiresDiscount = in_array($benefit, ['percentage_discount', 'flat_discount', 'spend_save', 'quantity_discount'], true);

        return [
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['required', 'string', 'max:255', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', Rule::unique('offers', 'slug')->ignore($offer?->id)],
            'benefit_type' => ['required', Rule::in($registry->keys())],
            'sale_mode' => ['required', Rule::in(collect(config('offers-promotions.sale_modes', []))->pluck('value')->all())],
            'status' => ['required', Rule::in($offer ? ['draft', 'active', 'paused'] : ['draft', 'active'])],
            'description' => ['nullable', 'string', 'max:5000'],
            'discount_type' => ['required', Rule::in(['percentage', 'fixed'])],
            'discount_value' => [$requiresDiscount ? 'required' : 'nullable', 'numeric', $requiresDiscount ? 'gt:0' : 'min:0', $this->input('discount_type') === 'percentage' ? 'max:100' : 'max:999999999'],
            'pricing_mode' => ['required', Rule::in([$pricingMode])],
            'participation_required' => ['required', 'boolean'],
            'fixed_offer_price' => [$pricingMode === 'fixed_price' ? 'required' : 'nullable', 'nullable', 'numeric', 'gt:0', 'max:999999999'],
            'minimum_offer_price' => [$pricingMode === 'price_range' ? 'required' : 'nullable', 'nullable', 'numeric', 'gt:0', 'max:999999999'],
            'maximum_offer_price' => [$pricingMode === 'price_range' ? 'required' : 'nullable', 'nullable', 'numeric', 'gt:0', 'gte:minimum_offer_price', 'max:999999999'],
            'minimum_purchase' => [in_array($benefit, ['spend_save', 'free_gift'], true) ? 'required' : 'nullable', 'numeric', in_array($benefit, ['spend_save', 'free_gift'], true) ? 'gt:0' : 'min:0', 'max:999999999'],
            'maximum_discount' => ['nullable', 'numeric', 'gt:0', 'max:999999999'],
            'starts_at' => ['required', 'date'],
            'ends_at' => [$this->input('sale_mode') === 'flash' ? 'required' : 'nullable', 'date', ...($this->filled('starts_at') ? ['after:starts_at'] : [])],
            'priority' => ['required', 'integer', 'min:0', 'max:1000000'],
            'allow_coupons' => ['required', 'boolean'],
            'seller_participation' => ['required', 'boolean'],
            'approval_required' => ['required', 'boolean'],
            'settings' => ['required', 'array:'.implode(',', $registry->settingKeys())],
            ...$registry->settingRules($benefit),
            'product_scope' => ['required', Rule::in(['all', 'products', 'categories', 'collections'])],
            'customer_scope' => ['required', Rule::in(['everyone', 'registered', 'customers', 'audiences', 'custom'])],
            'targets' => ['required', 'array'],
            'targets.product_ids' => ['nullable', 'array', 'max:5000'],
            'targets.product_ids.*' => ['integer', 'distinct', 'exists:ecommerce_products,id'],
            'targets.category_ids' => ['nullable', 'array', 'max:500'],
            'targets.category_ids.*' => ['integer', 'distinct', Rule::exists('categories', 'id')->where('module_key', 'ecommerce')],
            'targets.collection_ids' => ['nullable', 'array', 'max:500'],
            'targets.collection_ids.*' => ['integer', 'distinct', 'exists:ecommerce_collections,id'],
            'targets.excluded_product_ids' => ['nullable', 'array', 'max:5000'],
            'targets.excluded_product_ids.*' => ['integer', 'distinct', 'exists:ecommerce_products,id'],
            'targets.customer_ids' => ['nullable', 'array', 'max:5000'],
            'targets.customer_ids.*' => ['integer', 'distinct', 'exists:customers,id'],
            'targets.audience_ids' => ['nullable', 'array', 'max:500'],
            'targets.audience_ids.*' => ['integer', 'distinct', 'exists:customer_audiences,id'],
            'targets.seller_ids' => ['nullable', 'array', 'max:500'],
            'targets.seller_ids.*' => ['integer', 'distinct', 'exists:sellers,id'],
            'eligibility_rules' => ['nullable', 'array:customer,checkout'],
            'eligibility_rules.customer' => ['nullable', 'array'],
            'eligibility_rules.customer.first_order' => ['nullable', 'boolean'],
            'eligibility_rules.customer.min_order_count' => ['nullable', 'integer', 'min:0'],
            'eligibility_rules.customer.max_order_count' => ['nullable', 'integer', 'gte:eligibility_rules.customer.min_order_count'],
            'eligibility_rules.customer.min_order_spend' => ['nullable', 'numeric', 'min:0'],
            'eligibility_rules.customer.no_order_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'eligibility_rules.customer.country' => ['nullable', 'string', 'max:100'],
            'eligibility_rules.customer.state' => ['nullable', 'string', 'max:100'],
            'eligibility_rules.customer.city' => ['nullable', 'string', 'max:100'],
            'eligibility_rules.checkout' => ['nullable', 'array:payment_method_keys'],
            'eligibility_rules.checkout.payment_method_keys' => ['nullable', 'array', 'max:20'],
            'eligibility_rules.checkout.payment_method_keys.*' => ['string', 'distinct', Rule::exists('payment_methods', 'key')->where('is_active', true)],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            if (! $validator->errors()->has('starts_at') && $this->filled('starts_at')) {
                $start = Carbon::parse($this->input('starts_at'));
                $original = $this->route('offer')?->starts_at;
                if (! $original?->equalTo($start) && $start->lt(now()->startOfMinute())) {
                    $validator->errors()->add('starts_at', 'Start time cannot be in the past.');
                }
            }
            $target = match ($this->input('product_scope')) {
                'products' => 'product_ids', 'categories' => 'category_ids', 'collections' => 'collection_ids', default => null,
            };
            if ($target && ! ($target === 'product_ids' && $this->boolean('participation_required')) && empty($this->input("targets.{$target}", []))) {
                $validator->errors()->add("targets.{$target}", 'Select at least one target.');
            }
            $customer = match ($this->input('customer_scope')) {
                'customers' => 'customer_ids', 'audiences' => 'audience_ids', default => null,
            };
            if ($customer && empty($this->input("targets.{$customer}", []))) {
                $validator->errors()->add("targets.{$customer}", 'Select at least one customer target.');
            }
            if ($this->input('customer_scope') === 'custom'
                && collect($this->input('eligibility_rules.customer', []))
                    ->filter(fn ($value) => is_bool($value) ? $value : filled($value))->isEmpty()) {
                $validator->errors()->add('eligibility_rules.customer', 'Add at least one customer condition.');
            }
            if ($this->filled('eligibility_rules.checkout.payment_method_keys')
                && in_array(app(OfferBenefitRegistry::class)->family((string) $this->input('benefit_type')), ['product_price', 'bundle'], true)) {
                $validator->errors()->add(
                    'eligibility_rules.checkout.payment_method_keys',
                    'Payment method conditions are available for checkout benefits only.',
                );
            }
            if ($this->input('benefit_type') === 'discount_range') {
                $minimum = (float) $this->input('settings.minimum_seller_discount_percent');
                $maximum = (float) $this->input('settings.maximum_seller_discount_percent');
                if ($minimum <= 0 || $maximum < $minimum) {
                    $validator->errors()->add('settings.maximum_seller_discount_percent', 'Enter a valid minimum and maximum discount.');
                }
            }
            if ($this->input('benefit_type') === 'bundle_price' && filled($this->input('settings.bundle_price'))
                && (int) $this->input('settings.maximum_products') !== (int) $this->input('settings.minimum_products')) {
                $validator->errors()->add('settings.maximum_products', 'For an exact bundle price, minimum and maximum product counts must match.');
            }
            if ($this->input('benefit_type') === 'bundle_price' && $this->input('product_scope') !== 'products') {
                $validator->errors()->add('product_scope', 'Bundle products are added individually after saving.');
            }
            $settings = $this->input('settings', []);
            $totalLimit = (int) ($settings['offer_quantity'] ?? 0);
            foreach (['per_customer_limit', 'per_order_limit'] as $limitKey) {
                if ($totalLimit > 0 && (int) ($settings[$limitKey] ?? 0) > $totalLimit) {
                    $validator->errors()->add(
                        "settings.{$limitKey}",
                        'This limit cannot exceed the total offer uses.',
                    );
                }
            }
            if ($this->input('sale_mode') === 'clearance') {
                $runUntil = $settings['clearance_run_until'] ?? 'stock';
                if (in_array($runUntil, ['end_date', 'either'], true) && ! $this->filled('ends_at')) {
                    $validator->errors()->add('ends_at', 'Choose an end time for this clearance rule.');
                }
                if (in_array($runUntil, ['stock', 'either'], true)
                    && ! filled($settings['default_offer_quantity'] ?? null)) {
                    $validator->errors()->add(
                        'settings.default_offer_quantity',
                        'Enter a default clearance quantity when stock controls the end of the sale.',
                    );
                }
            }
            if (($settings['seller_participation_mode'] ?? 'admin_only') === 'selected'
                && empty($this->input('targets.seller_ids', []))) {
                $validator->errors()->add('targets.seller_ids', 'Select at least one seller.');
            }
            if (filled($settings['submission_deadline'] ?? null)
                && Carbon::parse($settings['submission_deadline'])->gt(Carbon::parse($this->input('starts_at')))) {
                $validator->errors()->add(
                    'settings.submission_deadline',
                    'Submission deadline must be before the offer starts.',
                );
            }
        }];
    }

    protected function prepareForValidation(): void
    {
        $registry = app(OfferBenefitRegistry::class);
        $benefit = (string) $this->input('benefit_type', 'percentage_discount');
        $pricingMode = $registry->pricingMode($benefit);
        $discountType = in_array($benefit, ['spend_save', 'quantity_discount', 'tiered_discount'], true)
            ? (string) $this->input('discount_type', 'percentage')
            : $registry->discountType($benefit, (string) $this->input('discount_type', 'percentage'));
        $sellerOffersEnabled = app(SellerOfferAvailability::class)->enabled();
        $settings = $this->input('settings', []);
        $participationMode = $sellerOffersEnabled
            ? (string) ($settings['seller_participation_mode'] ?? 'admin_only')
            : 'admin_only';
        $sellerParticipation = $participationMode !== 'admin_only';
        $participationRequired = $this->input('product_scope') === 'products'
            || $benefit === 'bundle_price'
            || $benefit === 'cross_sell'
            || in_array($pricingMode, ['price_range', 'discount_range'], true)
            || $sellerParticipation
            || $this->boolean('participation_required');
        $name = trim((string) $this->input('name'));
        $slug = trim((string) $this->input('slug'));
        $settings['seller_participation_mode'] = $participationMode;
        if (filled($settings['submission_deadline'] ?? null)) {
            $settings['submission_deadline'] = $this->utcScheduleTime($settings['submission_deadline']);
        }
        if ($benefit === 'bundle_price') {
            $settings['maximum_products'] = $settings['minimum_products'] ?? null;
        }
        if ($benefit === 'cross_sell') {
            $settings['reward_scope'] = 'specific_products';
        }
        if ($benefit === 'free_gift') {
            $giftQuantity = $settings['gift_quantity'] ?? 1;
            $settings = [
                ...$settings,
                'buy_quantity' => 1,
                'reward_quantity' => $giftQuantity,
                'reward_scope' => 'specific_products',
                'reward_discount_type' => 'percentage',
                'reward_discount_value' => 100,
                'repeat_reward' => false,
                'max_reward_quantity' => $giftQuantity,
            ];
        }

        $this->merge([
            'name' => $name,
            'slug' => Str::slug($slug !== '' ? $slug : $name),
            'benefit_type' => $benefit,
            'sale_mode' => $this->input('sale_mode', 'standard'),
            'pricing_mode' => $pricingMode,
            'discount_type' => $discountType,
            'starts_at' => $this->utcScheduleTime($this->input('starts_at')),
            'ends_at' => $this->utcScheduleTime($this->input('ends_at')),
            'participation_required' => $participationRequired,
            'seller_participation' => $sellerParticipation,
            'approval_required' => $sellerParticipation && $this->boolean('approval_required'),
            'product_scope' => in_array($benefit, ['bundle_price', 'cross_sell'], true)
                ? 'products'
                : $this->input('product_scope'),
            'customer_scope' => $benefit === 'cashback' && $this->input('customer_scope') === 'everyone'
                ? 'registered'
                : $this->input('customer_scope'),
            'settings' => $settings,
            ...(! $this->route('offer') && ($participationRequired || ! $this->has('status')) ? ['status' => $participationRequired ? 'draft' : 'active'] : []),
            ...(! $sellerOffersEnabled ? ['seller_participation' => false, 'approval_required' => false] : []),
        ]);
    }

    private function utcScheduleTime(mixed $value): mixed
    {
        if (! is_string($value) || trim($value) === '') {
            return $value;
        }
        try {
            return Carbon::parse($value, business_timezone())->utc()->toDateTimeString();
        } catch (Throwable) {
            return $value;
        }
    }
}
