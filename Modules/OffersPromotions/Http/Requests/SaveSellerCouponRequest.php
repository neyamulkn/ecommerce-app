<?php

namespace Modules\OffersPromotions\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Throwable;

class SaveSellerCouponRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $coupon = $this->route('coupon');

        return [
            'name' => ['required', 'string', 'max:255'],
            'code' => ['required', 'string', 'max:64', 'regex:/^[A-Z0-9_-]+$/', Rule::unique('ecommerce_coupons', 'code')->ignore($coupon?->id)],
            'type' => ['required', Rule::in(['fixed', 'percentage', 'free_shipping'])],
            'value' => ['required', 'numeric', $this->input('type') === 'free_shipping' ? 'min:0' : 'min:0.01', $this->input('type') === 'percentage' ? 'max:100' : 'max:999999999'],
            'minimum_purchase' => ['nullable', 'numeric', 'min:0', 'max:999999999'],
            'maximum_discount' => ['nullable', 'numeric', 'gt:0', 'max:999999999'],
            'usage_limit' => ['nullable', 'integer', 'min:1', 'max:1000000000'],
            'uses_per_customer' => ['nullable', 'integer', 'min:1', 'max:1000000000'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', ...($this->filled('starts_at') ? ['after:starts_at'] : [])],
            'allow_sale_products' => ['required', 'boolean'],
            'product_ids' => ['required', 'array', 'min:1', 'max:5000'],
            'product_ids.*' => ['integer', 'distinct', 'exists:ecommerce_products,id'],
        ];
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => trim((string) $this->input('name')),
            'code' => strtoupper(trim((string) $this->input('code'))),
            'minimum_purchase' => $this->input('minimum_purchase', 0),
            'allow_sale_products' => $this->boolean('allow_sale_products'),
            'starts_at' => $this->utcTime($this->input('starts_at')),
            'ends_at' => $this->utcTime($this->input('ends_at')),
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
