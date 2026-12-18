<?php

namespace Addons\SellerSubscriptions\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AssignSellerSubscriptionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'seller_id' => [
                'required',
                'integer',
                Rule::exists('sellers', 'id')->whereNull('deleted_at')->where('status', 'active'),
            ],
            'plan_id' => [
                'required',
                'integer',
                Rule::exists('seller_subscription_plans', 'id')->whereNull('deleted_at')->where('status', 'active'),
            ],
        ];
    }
}
