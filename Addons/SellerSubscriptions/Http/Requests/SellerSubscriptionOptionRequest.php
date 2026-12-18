<?php

namespace Addons\SellerSubscriptions\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SellerSubscriptionOptionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:150'],
            'selected_id' => [
                'nullable',
                'integer',
                Rule::exists('sellers', 'id')->whereNull('deleted_at'),
            ],
        ];
    }
}
