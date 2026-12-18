<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateEcommerceSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $rules = [
            'settings' => ['required', 'array'],
            'settings.checkout' => ['required', 'array'],
            'settings.checkout.allow_guest_checkout' => ['required', 'boolean'],
            'settings.checkout.allow_login_during_checkout' => ['required', 'boolean'],
            'settings.checkout.allow_account_creation' => ['required', 'boolean'],
            'settings.checkout.guest_cart_expiry_days' => ['required', 'integer', 'min:1', 'max:365'],
            'settings.checkout.checkout_session_minutes' => ['required', 'integer', 'min:10', 'max:1440'],
            'settings.checkout.free_shipping_minimum' => ['nullable', 'numeric', 'min:0'],
            'settings.product_card' => ['sometimes', 'array'],
            'settings.product_card.preset' => ['sometimes', Rule::in(['minimal', 'standard', 'deal', 'custom'])],
            'settings.product_card.show_discount_badge' => ['sometimes', 'boolean'],
            'settings.product_card.show_wishlist' => ['sometimes', 'boolean'],
            'settings.product_card.show_brand' => ['sometimes', 'boolean'],
            'settings.product_card.show_rating' => ['sometimes', 'boolean'],
            'settings.product_card.show_review_count' => ['sometimes', 'boolean'],
            'settings.product_card.show_compare_price' => ['sometimes', 'boolean'],
            'settings.product_card.show_savings' => ['sometimes', 'boolean'],
            'settings.product_card.low_stock' => ['sometimes', Rule::in(['never', 'offers', 'always'])],
            'settings.product_card.show_add_to_cart' => ['sometimes', 'boolean'],
            'settings.product_card.image_ratio' => ['sometimes', Rule::in(['square', 'portrait', 'landscape'])],
            'settings.product_card.image_fit' => ['sometimes', Rule::in(['cover', 'contain'])],
            'settings.product_card.corners' => ['sometimes', Rule::in(['sharp', 'rounded', 'soft'])],
            'settings.product_card.surface' => ['sometimes', Rule::in(['border', 'shadow', 'plain'])],
            'settings.product_card.hover' => ['sometimes', Rule::in(['lift', 'zoom', 'none'])],
            'settings.product_card.title_lines' => ['sometimes', 'integer', Rule::in([1, 2])],
            'settings.product_card.button_style' => ['sometimes', Rule::in(['outline', 'filled', 'icon'])],
            'settings.product_card.button_text' => ['nullable', 'string', 'max:30'],
            'settings.order_approval' => ['required', 'array'],
            'settings.order_approval.automation_enabled' => ['required', 'boolean'],
            'settings.order_approval.auto_confirm_returning_customers' => ['required', 'boolean'],
            'settings.order_approval.completed_orders_required' => ['required', 'integer', 'min:1', 'max:100'],
            'settings.order_approval.always_review_guest_orders' => ['required', 'boolean'],
            'settings.order_approval.review_orders_above' => ['nullable', 'numeric', 'min:0'],
            'settings.payment_handling' => ['required', 'array'],
            'settings.payment_handling.auto_confirm_fully_paid_orders' => ['required', 'boolean'],
            'settings.store_credit' => ['required', 'array'],
            'settings.store_credit.enabled' => ['required', 'boolean'],
            'settings.store_credit.allow_at_checkout' => ['required', 'boolean'],
            'settings.store_credit.allow_customer_refund_choice' => ['required', 'boolean'],
            'settings.store_credit.default_refund_destination' => ['required', 'in:original_payment,store_credit'],
            'settings.cancellations' => ['required', 'array'],
            'settings.cancellations.customer_requests_enabled' => ['required', 'boolean'],
            'settings.returns' => ['required', 'array'],
            'settings.returns.customer_requests_enabled' => ['required', 'boolean'],
            'settings.returns.return_window_days' => ['required', 'integer', 'min:1', 'max:365'],
            'settings.returns.instructions' => ['nullable', 'string', 'max:2000'],
        ];

        return $rules;
    }
}
