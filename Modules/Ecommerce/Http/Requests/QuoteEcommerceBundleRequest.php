<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class QuoteEcommerceBundleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'configuration' => ['nullable', 'array:bundle_variants,bundle_items'],
            'configuration.bundle_items' => ['nullable', 'array', 'max:20'],
            'configuration.bundle_items.*' => ['required', 'integer', 'min:1', 'max:20'],
            'configuration.bundle_variants' => ['nullable', 'array', 'max:20'],
            'configuration.bundle_variants.*' => ['required', 'integer', 'min:1'],
            'quantity' => ['required', 'integer', 'min:1', 'max:100000'],
        ];
    }
}
