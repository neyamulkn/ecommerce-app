<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorefrontProductIndexRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            ...self::filterRules(),
            'on_sale' => ['nullable', 'boolean'],
            'featured' => ['nullable', 'boolean'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:48'],
            'include_filters' => ['nullable', 'boolean'],
        ];
    }

    /** Shopper filters and sort, shared with other product lists (e.g. offer pages). */
    public static function filterRules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:255'],
            // One slug or brand, or several separated by commas.
            'category' => ['nullable', 'string', 'max:1000'],
            'brand' => ['nullable', 'string', 'max:1000'],
            'min_price' => ['nullable', 'numeric', 'min:0'],
            'max_price' => ['nullable', 'numeric', 'min:0'],
            'min_discount' => ['nullable', 'integer', 'between:1,99'],
            'min_rating' => ['nullable', 'integer', 'between:1,5'],
            'in_stock' => ['nullable', 'boolean'],
            'sort' => ['nullable', Rule::in(['latest', 'name', 'price_low', 'price_high', 'discount', 'rating'])],
        ];
    }
}
