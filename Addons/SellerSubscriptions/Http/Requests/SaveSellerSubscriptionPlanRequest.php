<?php

namespace Addons\SellerSubscriptions\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveSellerSubscriptionPlanRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:150'],
            'description' => ['nullable', 'string', 'max:2000'],
            'billing_interval' => ['required', Rule::in(['monthly', 'yearly', 'lifetime'])],
            'price' => ['required', 'numeric', 'min:0', 'max:999999999999.99'],
            'commission_behavior' => ['required', Rule::in(['normal', 'free', 'override', 'discount'])],
            'commission_value' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'entitlements' => ['nullable', 'array'],
            'entitlements.product_listing_limit' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'entitlements.staff_account_limit' => ['nullable', 'integer', 'min:0', 'max:100000'],
            'entitlements.offer_creation_limit' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'entitlements.coupon_creation_limit' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'entitlements.campaign_participation' => ['required', 'boolean'],
            'entitlements.advanced_reports' => ['required', 'boolean'],
            'entitlements.bulk_product_tools' => ['required', 'boolean'],
            'entitlements.priority_support' => ['required', 'boolean'],
            'trial_days' => ['required', 'integer', 'min:0', 'max:365'],
            'status' => ['required', Rule::in(['active', 'inactive'])],
            'sort_order' => ['required', 'integer', 'min:0', 'max:9999'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            $behavior = $this->input('commission_behavior');
            if (in_array($behavior, ['override', 'discount'], true) && $this->input('commission_value') === null) {
                $validator->errors()->add('commission_value', 'Enter the commission percentage for this benefit.');
            }
        }];
    }
}
