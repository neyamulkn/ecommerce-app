<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveEcommerceCouponRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['code' => strtoupper(trim((string) $this->input('code')))]);

    }

    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'max:64', 'regex:/^[A-Z0-9_-]+$/', Rule::unique('ecommerce_coupons')->ignore($this->route('coupon')?->id)],
            'name' => ['required', 'string', 'max:255'],
            'type' => ['required', Rule::in(['fixed', 'percentage', 'free_shipping'])],
            'value' => ['required', 'numeric', $this->input('type') === 'free_shipping' ? 'min:0' : 'min:0.01', $this->input('type') === 'percentage' ? 'max:100' : 'max:999999999'],
            'minimum_purchase' => ['required', 'numeric', 'min:0', 'max:999999999'],
            'maximum_discount' => ['nullable', 'numeric', 'gt:0', 'max:999999999'],
            'usage_limit' => ['nullable', 'integer', 'min:1', 'max:1000000000'],
            'uses_per_customer' => ['nullable', 'integer', 'min:1', 'max:1000000000'],
            'is_active' => ['required', 'boolean'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', ...($this->filled('starts_at') ? ['after:starts_at'] : [])],
            'conditions' => ['required', 'array:applies_to,product_ids,category_ids,collection_ids,customer_ids,audience_ids,customer_scope,customer_rules,excluded_product_ids,excluded_category_ids,first_order_only,allow_sale_products'],
            'conditions.customer_scope' => ['required', Rule::in(['all', 'selected', 'audiences', 'matching'])],
            'conditions.customer_rules' => ['required_if:conditions.customer_scope,matching', 'array:min_orders,max_orders,min_spending,inactive_days,last_order_from,last_order_until'],
            'conditions.customer_rules.min_orders' => ['sometimes', 'integer', 'min:0', 'max:1000000'],
            'conditions.customer_rules.max_orders' => ['sometimes', 'integer', 'min:0', 'max:1000000', ...($this->filled('conditions.customer_rules.min_orders') ? ['gte:conditions.customer_rules.min_orders'] : [])],
            'conditions.customer_rules.min_spending' => ['sometimes', 'numeric', 'min:0', 'max:999999999'],
            'conditions.customer_rules.inactive_days' => ['sometimes', 'integer', 'min:1', 'max:36500'],
            'conditions.customer_rules.last_order_from' => ['sometimes', 'date_format:Y-m-d'],
            'conditions.customer_rules.last_order_until' => ['sometimes', 'date_format:Y-m-d', ...($this->filled('conditions.customer_rules.last_order_from') ? ['after_or_equal:conditions.customer_rules.last_order_from'] : [])],
            'conditions.excluded_product_ids' => ['sometimes', 'array', 'max:500'],
            'conditions.excluded_product_ids.*' => ['integer', 'distinct', 'exists:ecommerce_products,id'],
            'conditions.excluded_category_ids' => ['sometimes', 'array', 'max:500'],
            'conditions.excluded_category_ids.*' => ['integer', 'distinct', Rule::exists('categories', 'id')->where('module_key', 'ecommerce')],
            'conditions.applies_to' => ['required', Rule::in(['all', 'products', 'categories', 'collections'])],
            'conditions.product_ids' => ['required_if:conditions.applies_to,products', 'array', ...($this->input('conditions.applies_to') === 'products' ? ['min:1'] : []), 'max:5000'],
            'conditions.product_ids.*' => ['integer', 'distinct', 'exists:ecommerce_products,id'],
            'conditions.category_ids' => ['required_if:conditions.applies_to,categories', 'array', ...($this->input('conditions.applies_to') === 'categories' ? ['min:1'] : []), 'max:1000'],
            'conditions.category_ids.*' => ['integer', 'distinct', Rule::exists('categories', 'id')->where('module_key', 'ecommerce')],
            'conditions.collection_ids' => ['required_if:conditions.applies_to,collections', 'array', ...($this->input('conditions.applies_to') === 'collections' ? ['min:1'] : []), 'max:50'],
            'conditions.collection_ids.*' => ['integer', 'distinct', 'exists:ecommerce_collections,id'],
            'conditions.customer_ids' => ['required_if:conditions.customer_scope,selected', 'array', ...($this->input('conditions.customer_scope') === 'selected' ? ['min:1'] : []), 'max:5000'],
            'conditions.customer_ids.*' => ['integer', 'distinct', 'exists:customers,id'],
            'conditions.audience_ids' => ['required_if:conditions.customer_scope,audiences', 'array', ...($this->input('conditions.customer_scope') === 'audiences' ? ['min:1'] : []), 'max:50'],
            'conditions.audience_ids.*' => ['integer', 'distinct', Rule::exists('customer_audiences', 'id')->whereNull('deleted_at')->where('is_active', true)],
            'conditions.first_order_only' => ['sometimes', 'boolean'],
            'conditions.allow_sale_products' => ['sometimes', 'boolean'],
        ];
    }
}
