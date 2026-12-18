<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveEcommerceCollectionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $collectionId = $this->route('collection')?->id;

        return [
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['required', 'string', 'max:255', Rule::unique('ecommerce_collections', 'slug')->ignore($collectionId)],
            'description' => ['nullable', 'string', 'max:5000'],
            'image' => ['nullable'],
            'mode' => ['required', Rule::in(['manual', 'dynamic'])],
            'visibility' => ['required', Rule::in(['public', 'internal'])],
            'status' => ['required', Rule::in(['active', 'inactive'])],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'product_ids' => ['nullable', 'array', 'max:500'],
            'product_ids.*' => ['integer', 'distinct', 'exists:ecommerce_products,id'],
            'rules' => ['nullable', 'array'],
            'rules.category_ids' => ['nullable', 'array', 'max:100'],
            'rules.category_ids.*' => [
                'integer',
                'distinct',
                Rule::exists('categories', 'id')->where('module_key', 'ecommerce'),
            ],
            'rules.brands' => ['nullable', 'array', 'max:100'],
            'rules.brands.*' => ['string', 'max:255'],
            'rules.minimum_price' => ['nullable', 'numeric', 'min:0'],
            'rules.maximum_price' => ['nullable', 'numeric', 'gte:rules.minimum_price'],
            'rules.stock_status' => ['nullable', Rule::in(['in_stock', 'out_of_stock', 'low_stock'])],
            'rules.tags' => ['nullable', 'array', 'max:50'],
            'rules.tags.*' => ['string', 'max:100'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($this->input('mode') !== 'dynamic') {
                    return;
                }

                $rules = collect($this->input('rules', []))
                    ->filter(fn (mixed $value): bool => is_array($value) ? count($value) > 0 : filled($value));

                if ($rules->isEmpty()) {
                    $validator->errors()->add('rules', 'Add at least one rule for a dynamic collection.');
                }
            },
        ];
    }
}
