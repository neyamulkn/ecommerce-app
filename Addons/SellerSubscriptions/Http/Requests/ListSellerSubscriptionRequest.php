<?php

namespace Addons\SellerSubscriptions\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ListSellerSubscriptionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'max:150'],
            'status' => ['nullable', Rule::in(['active', 'inactive', 'trialing', 'cancelled', 'expired'])],
            'plan_id' => ['nullable', 'integer', 'exists:seller_subscription_plans,id'],
            'seller_id' => ['nullable', 'integer', 'exists:sellers,id'],
            'cursor' => ['nullable', 'string'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:50'],
        ];
    }
}
