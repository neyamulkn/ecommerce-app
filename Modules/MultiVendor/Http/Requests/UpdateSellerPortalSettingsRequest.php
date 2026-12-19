<?php

namespace Modules\MultiVendor\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateSellerPortalSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'registration_enabled' => ['required', 'boolean'],
            'require_email_verification' => ['required', 'boolean'],
            'require_admin_approval' => ['required', 'boolean'],
            'fulfillment_mode' => ['required', Rule::in(['admin', 'seller'])],
            'return_management_mode' => ['required', Rule::in(['admin', 'seller'])],
            'shipping_charge_mode' => ['sometimes', Rule::in(['order', 'seller', 'seller_rates'])],
            'pay_shipping_to_sellers' => ['sometimes', 'boolean'],
            'sellers_choose_cod' => ['sometimes', 'boolean'],
            'commission_enabled' => ['required', 'boolean'],
            'settlement_hold_days' => ['required', 'integer', 'min:0', 'max:365'],
            'minimum_payout_amount' => ['required', 'numeric', 'min:0', 'max:999999999999.99'],
        ];
    }
}
