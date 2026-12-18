<?php

namespace Addons\EcommerceB2BWholesale\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class B2BCustomerResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'customer_id' => $this->customer_id,
            'customer' => [
                'id' => $this->customer?->id,
                'customer_code' => $this->customer?->customer_code,
                'name' => $this->customer?->name,
                'first_name' => $this->customer?->first_name,
                'last_name' => $this->customer?->last_name,
                'company_name' => $this->customer?->company_name,
                'email' => $this->customer?->email,
                'phone' => $this->customer?->phone,
                'present_country_id' => $this->customer?->present_country_id,
                'present_country' => $this->customer?->present_country,
                'present_state' => $this->customer?->present_state,
                'present_city' => $this->customer?->present_city,
                'present_postal_code' => $this->customer?->present_postal_code,
                'present_address' => $this->customer?->present_address,
                'portal_enabled' => (bool) $this->customer?->portal_enabled,
            ],
            'customer_group' => $this->whenLoaded('customerGroup', fn () => $this->customerGroup ? ['id' => $this->customerGroup->id, 'name' => $this->customerGroup->name, 'slug' => $this->customerGroup->slug] : null),
            'payment_term' => $this->whenLoaded('paymentTerm', fn () => $this->paymentTerm ? ['id' => $this->paymentTerm->id, 'name' => $this->paymentTerm->name, 'slug' => $this->paymentTerm->slug, 'due_days' => $this->paymentTerm->due_days] : null),
            'status' => $this->status,
            'credit_limit' => (float) $this->credit_limit,
            'approved_at' => $this->approved_at?->toISOString(),
            'notes' => $this->notes,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
