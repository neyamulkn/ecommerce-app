<?php

namespace App\Http\Resources\CustomerPortal;

use App\Services\CustomerPortalSettingsService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CustomerAccountResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $settings = app(CustomerPortalSettingsService::class);
        $customer = $this->customer;

        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'phone' => $this->phone,
            'photo_url' => $this->photo_url,
            'status' => $this->status,
            'timezone' => $this->timezone ?: $customer?->timezone,
            'email_verified' => $this->hasVerifiedEmail(),
            'phone_verified' => $this->phone_verified_at !== null,
            'email_verification_required' => $settings->requiresEmailVerification(),
            'phone_verification_required' => $settings->requiresPhoneVerification(),
            'contact_change_verification' => [
                'email' => $settings->requiresContactChangeVerification('email'),
                'phone' => $settings->requiresContactChangeVerification('phone'),
                'phone_delivery_channels' => $settings->phoneOtpDeliveryChannels(),
            ],
            'customer' => $customer ? [
                'id' => $customer->id,
                'customer_code' => $customer->customer_code,
                'customer_type' => $customer->customer_type,
                'first_name' => $customer->first_name,
                'last_name' => $customer->last_name,
                'company_name' => $customer->company_name,
                'email' => $customer->email,
                'phone' => $customer->phone,
                'present_address' => $customer->present_address ?: $customer->address,
                'present_city' => $customer->present_city ?: $customer->city,
                'present_state' => $customer->present_state ?: $customer->state,
                'present_postal_code' => $customer->present_postal_code ?: $customer->zip_code,
                'present_country' => $customer->present_country ?: $customer->country,
                'timezone' => $customer->timezone,
            ] : null,
        ];
    }
}
