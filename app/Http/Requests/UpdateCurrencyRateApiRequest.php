<?php

namespace App\Http\Requests;

use App\Services\CurrencyRateApiService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCurrencyRateApiRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->hasPermission('settings-edit');
    }

    public function rules(): array
    {
        return [
            'provider' => ['required', Rule::in(array_keys(CurrencyRateApiService::PROVIDERS))],
            'auto_sync' => ['required', 'boolean'],
            'api_key' => ['nullable', 'string', 'max:200', 'regex:/^[A-Za-z0-9_-]+$/'],
            'clear_api_key' => ['nullable', 'boolean'],
        ];
    }
}
