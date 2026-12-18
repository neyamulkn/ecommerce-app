<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Validation\Rule;
use Modules\Ecommerce\Models\EcommerceOrder;

class StoreAdminEcommerceOrderRequest extends QuoteAdminEcommerceOrderRequest
{
    public function rules(): array
    {
        $recordsPayment = $this->input('payment_mode') === EcommerceOrder::PAYMENT_MODE_RECORD;

        return [
            ...parent::rules(),
            'walk_in_customer' => ['nullable', 'array'],
            'walk_in_customer.name' => ['required_if:customer_mode,walk_in', 'nullable', 'string', 'max:255'],
            'walk_in_customer.phone' => ['required_if:customer_mode,walk_in', 'nullable', 'string', 'max:40'],
            'walk_in_customer.email' => ['nullable', 'email', 'max:255'],
            'shipping_address' => ['nullable', 'array'],
            'shipping_address.country_id' => ['nullable', 'integer', 'exists:locations,id'],
            'shipping_address.address' => ['nullable', 'string', 'max:500'],
            'shipping_address.area' => ['nullable', 'string', 'max:100'],
            'shipping_address.city' => ['nullable', 'string', 'max:100'],
            'shipping_address.district' => ['nullable', 'string', 'max:100'],
            'shipping_address.state' => ['nullable', 'string', 'max:100'],
            'shipping_address.postal_code' => ['nullable', 'string', 'max:30'],
            'shipping_address.country' => ['nullable', 'string', 'max:100'],
            'courier' => ['nullable', 'string', 'max:100'],
            'payment_mode' => ['required', Rule::in(EcommerceOrder::PAYMENT_MODES)],
            'payment_method' => [
                $recordsPayment ? 'required' : 'nullable',
                Rule::exists('payment_methods', 'key')->where(fn ($query) => $query
                    ->where('is_active', true)
                    ->whereIn('direction', ['receive', 'both'])),
            ],
            'received_amount' => [
                $recordsPayment ? 'required' : 'nullable',
                'numeric',
                $recordsPayment ? 'min:0.01' : 'min:0',
                'max:999999999999.99',
            ],
            'payment_reference' => ['nullable', 'string', 'max:190'],
            'payment_note' => ['nullable', 'string', 'max:1000'],
            'payment_details' => ['nullable', 'array'],
            'order_source' => ['required', Rule::in(EcommerceOrder::ORDER_SOURCES)],
            'assigned_to' => [
                'nullable',
                'integer',
                Rule::exists('users', 'id')->where(fn ($query) => $query->where('status', 'active')),
            ],
            'customer_note' => ['nullable', 'string', 'max:1000'],
            'internal_note' => ['nullable', 'string', 'max:2000'],
            'create_confirmed' => ['nullable', 'boolean'],
        ];
    }
}
