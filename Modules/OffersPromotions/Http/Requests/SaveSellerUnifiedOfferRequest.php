<?php

namespace Modules\OffersPromotions\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\MultiVendor\Services\SellerPortalAccountService;
use Modules\OffersPromotions\Services\OfferBenefitRegistry;
use Throwable;

class SaveSellerUnifiedOfferRequest extends FormRequest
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
        $mode = $registry->pricingMode($benefit);

        return [
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['required', 'string', 'max:255', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', Rule::unique('offers', 'slug')->ignore($offer?->id)],
            'benefit_type' => ['required', Rule::in($registry->keys())],
            'sale_mode' => ['required', Rule::in(collect(config('offers-promotions.sale_modes', []))->pluck('value')->all())],
            'description' => ['nullable', 'string', 'max:5000'],
            'discount_type' => ['required', Rule::in(['percentage', 'fixed'])],
            'discount_value' => [$mode === 'automatic' && ! in_array($benefit, ['bundle_price', 'tiered_discount', 'buy_x_get_y', 'cross_sell', 'free_gift', 'free_shipping', 'cashback'], true) ? 'required' : 'nullable', 'numeric', 'min:0', $this->input('discount_type') === 'percentage' ? 'max:100' : 'max:999999999'],
            'pricing_mode' => ['required', Rule::in([$mode])],
            'fixed_offer_price' => [$mode === 'fixed_price' ? 'required' : 'nullable', 'nullable', 'numeric', 'gt:0', 'max:999999999'],
            'minimum_offer_price' => [$mode === 'price_range' ? 'required' : 'nullable', 'nullable', 'numeric', 'gt:0', 'max:999999999'],
            'maximum_offer_price' => [$mode === 'price_range' ? 'required' : 'nullable', 'nullable', 'numeric', 'gt:0', 'gte:minimum_offer_price', 'max:999999999'],
            'minimum_purchase' => [in_array($benefit, ['spend_save', 'free_gift'], true) ? 'required' : 'nullable', 'numeric', in_array($benefit, ['spend_save', 'free_gift'], true) ? 'gt:0' : 'min:0', 'max:999999999'],
            'maximum_discount' => ['nullable', 'numeric', 'gt:0', 'max:999999999'],
            'starts_at' => ['required', 'date'],
            'ends_at' => [$this->input('sale_mode') === 'flash' ? 'required' : 'nullable', 'date', 'after:starts_at'],
            'allow_coupons' => ['required', 'boolean'],
            'customer_scope' => ['required', Rule::in(['everyone', 'registered'])],
            'eligibility_rules' => ['nullable', 'array:customer,checkout'],
            'eligibility_rules.customer' => ['nullable', 'array:first_order'],
            'eligibility_rules.customer.first_order' => ['nullable', 'boolean'],
            'eligibility_rules.checkout' => ['nullable', 'array:payment_method_keys'],
            'eligibility_rules.checkout.payment_method_keys' => ['nullable', 'array', 'max:20'],
            'eligibility_rules.checkout.payment_method_keys.*' => ['string', 'distinct', Rule::exists('payment_methods', 'key')->where('is_active', true)],
            'settings' => ['present', 'array:'.implode(',', $registry->settingKeys())],
            ...$registry->settingRules($benefit),
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            if (! in_array($this->input('benefit_type'), ['buy_x_get_y', 'cross_sell', 'free_gift'], true)) {
                if ($this->filled('eligibility_rules.checkout.payment_method_keys')
                    && in_array(app(OfferBenefitRegistry::class)->family((string) $this->input('benefit_type')), ['product_price', 'bundle'], true)) {
                    $validator->errors()->add(
                        'eligibility_rules.checkout.payment_method_keys',
                        'Payment method conditions are available for checkout benefits only.',
                    );
                }

                return;
            }

            $productIds = collect($this->input('settings.reward_product_ids', []))
                ->map(fn ($id): int => (int) $id)->filter()->unique()->values();
            if ($productIds->isEmpty()) {
                return;
            }

            $seller = app(SellerPortalAccountService::class)->activeSeller($this->user('seller'));
            $ownedCount = EcommerceProduct::query()
                ->where('seller_id', $seller->id)
                ->whereIn('id', $productIds)
                ->count();
            if ($ownedCount !== $productIds->count()) {
                $validator->errors()->add(
                    'settings.reward_product_ids',
                    'Select reward products from your own store.',
                );
            }
        }];
    }

    protected function prepareForValidation(): void
    {
        $registry = app(OfferBenefitRegistry::class);
        $benefit = (string) $this->input('benefit_type', 'percentage_discount');
        $name = trim((string) $this->input('name'));
        $slug = trim((string) $this->input('slug'));
        $settings = $this->input('settings', []);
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
            'pricing_mode' => $registry->pricingMode($benefit),
            'discount_type' => in_array($benefit, ['spend_save', 'quantity_discount', 'tiered_discount'], true)
                ? $this->input('discount_type', 'percentage')
                : $registry->discountType($benefit, $this->input('discount_type', 'percentage')),
            'starts_at' => $this->utcTime($this->input('starts_at')),
            'ends_at' => $this->utcTime($this->input('ends_at')),
            'settings' => $settings,
            'minimum_purchase' => $this->input('minimum_purchase', 0),
            'allow_coupons' => $this->boolean('allow_coupons'),
            'customer_scope' => $benefit === 'cashback' && $this->input('customer_scope') === 'everyone'
                ? 'registered'
                : $this->input('customer_scope'),
        ]);
    }

    private function utcTime(mixed $value): mixed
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
