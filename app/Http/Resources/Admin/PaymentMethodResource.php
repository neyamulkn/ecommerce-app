<?php

namespace App\Http\Resources\Admin;

use App\Services\Payment\PaymentGateways;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PaymentMethodResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $usages = match ($this->direction) {
            'receive' => ['receive'],
            'pay' => ['pay', 'refund', 'payout_profile'],
            default => ['receive', 'pay', 'refund', 'payout_profile'],
        };

        $gateway = data_get($this->configuration, 'type') === PaymentGateways::METHOD_TYPE
            ? app(PaymentGateways::class)->find($this->key)
            : null;

        return [
            'id' => $this->id,
            'key' => $this->key,
            'name' => $this->name,
            'logo' => $this->logo,
            'direction' => $this->direction,
            'is_system' => $this->is_system,
            'type' => data_get($this->configuration, 'type', 'other'),
            'usages' => $usages,
            'gateway' => data_get($this->configuration, 'type') === PaymentGateways::METHOD_TYPE ? [
                'installed' => $gateway !== null,
                'ready' => (bool) $gateway?->ready(),
                'test_mode' => (bool) $gateway?->testMode(),
                'settings_path' => data_get($this->configuration, 'settings_path'),
            ] : null,
            'is_active' => $this->is_active,
            'is_checkout_enabled' => $this->is_checkout_enabled,
            'checkout_instructions' => data_get($this->configuration, 'checkout_instructions'),
            'requires_checkout_reference' => (bool) data_get($this->configuration, 'requires_checkout_reference', false),
            'allows_checkout_proof' => (bool) data_get($this->configuration, 'allows_checkout_proof', false),
            'sort_order' => $this->sort_order,
        ];
    }
}
