<?php

namespace App\Http\Requests;

use App\Models\Currency;
use App\Services\CurrencyService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CurrencyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $currency = $this->route('currency');
        $isReference = strtoupper(trim((string) $this->input('code'))) === CurrencyService::REFERENCE_CURRENCY;

        return [
            'code' => [
                'required',
                'string',
                'size:3',
                Rule::unique('currencies', 'code')->ignore($currency?->id),
            ],
            'name' => ['required', 'string', 'max:190'],
            'symbol' => ['required', 'string', 'max:12'],
            'symbol_position' => ['required', Rule::in(['before', 'after'])],
            'decimal_places' => ['required', 'integer', 'min:0', 'max:8'],
            'decimal_separator' => ['required', 'string', 'max:4'],
            'thousand_separator' => ['required', 'string', 'max:4', 'different:decimal_separator'],
            'is_base' => ['nullable', 'boolean'],
            'exchange_rate' => [Rule::requiredIf(! $isReference && ! $this->has('business_exchange_rate') && ! $currency?->exchange_rate), 'nullable', 'numeric', 'min:0.00000001', 'max:999999999999', 'decimal:0,8'],
            'business_exchange_rate' => ['sometimes', 'required', 'numeric', 'min:0.00000001', 'max:999999999999', 'decimal:0,8'],
            'rate_currency' => ['required_with:business_exchange_rate', 'string', 'size:3'],
            'status' => ['required', Rule::in([Currency::STATUS_ACTIVE, Currency::STATUS_INACTIVE])],
        ];
    }

    public function messages(): array
    {
        return [
            'exchange_rate.required' => 'Enter how much of this currency equals 1 USD.',
            'exchange_rate.numeric' => 'Enter a valid conversion rate.',
            'exchange_rate.min' => 'Conversion rate must be at least 0.00000001.',
            'exchange_rate.max' => 'Conversion rate is too large.',
            'exchange_rate.decimal' => 'Use up to 8 decimal places for the conversion rate.',
        ];
    }
}
