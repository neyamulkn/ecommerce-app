<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveEcommerceBundleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'bundle_type' => ['sometimes', Rule::in(['fixed', 'mix_match'])],
            'required_items' => ['required_if:bundle_type,mix_match', 'nullable', 'integer', 'min:2', 'max:20'],
            'allow_repeated_items' => ['sometimes', 'boolean'],
            'title' => ['required', 'string', 'max:255'],
            'slug' => ['required', 'string', 'max:255', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', Rule::unique('ecommerce_products')->ignore($this->route('product')?->id)],
            'sku' => ['required', 'string', 'max:100', Rule::unique('ecommerce_products')->ignore($this->route('product')?->id)],
            'short_description' => ['nullable', 'string', 'max:5000'],
            'description' => ['nullable', 'string', 'max:50000'],
            'thumbnail_media_id' => ['nullable', 'integer', Rule::exists('media', 'id')->where('visibility', 'public')],
            'status' => ['required', Rule::in(['draft', 'published'])],
            'visibility' => ['required', Rule::in(['public', 'catalog', 'private'])],
            'pricing_type' => ['required', Rule::in($this->input('bundle_type') === 'mix_match' ? ['fixed_price'] : ['fixed_price', 'percentage', 'fixed_discount', 'component_total'])],
            'pricing_value' => ['required_unless:pricing_type,component_total', 'nullable', 'numeric', 'gt:0', $this->input('pricing_type') === 'percentage' ? 'lt:100' : 'max:999999999'],
            'items' => ['required', 'array', 'min:2', 'max:20'],
            'items.*.component_product_id' => ['required', 'integer', 'distinct', 'exists:ecommerce_products,id'],
            'items.*.component_variant_id' => ['nullable', 'integer', 'exists:ecommerce_product_variants,id'],
            'items.*.variant_policy' => ['required', Rule::in(['fixed', 'customer_choice'])],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:1000'],
        ];
    }
}
