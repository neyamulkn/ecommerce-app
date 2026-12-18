<?php

namespace App\Services\Invoice;

use App\Models\Customer;
use App\Models\User;
use App\Services\Modules\ModuleOptionService;
use Illuminate\Validation\ValidationException;

class InvoiceSourceResolver
{
    public function __construct(private readonly ModuleOptionService $moduleRecords) {}

    /**
     * @return array{
     *     customer_id: ?int,
     *     billing_name: ?string,
     *     billing_email: ?string,
     *     billing_phone: ?string,
     *     billing_address: ?string,
     *     currency: ?string,
     *     source_type: ?string,
     *     source_id: ?int,
     *     module_key: ?string,
     *     items: array<int, array{title: string, description: ?string, quantity: float, unit_price: float}>,
     * }
     */
    public function resolve(string $sourceType, ?int $sourceId, ?User $viewer = null): array
    {
        if ($sourceType === 'customer') {
            return $this->resolveCustomer($sourceId, $viewer);
        }

        throw ValidationException::withMessages([
            'source_type' => 'Invalid invoice source type.',
        ]);
    }

    private function resolveCustomer(?int $sourceId, ?User $viewer): array
    {
        if (! $sourceId) {
            throw ValidationException::withMessages([
                'source_id' => 'Please select a customer.',
            ]);
        }

        $customer = $viewer
            ? $this->moduleRecords->findRelatedRecord('customer', $sourceId, $viewer)
            : Customer::query()->find($sourceId);

        if (! $customer instanceof Customer) {
            throw ValidationException::withMessages([
                'source_id' => 'The selected customer could not be found.',
            ]);
        }

        $customer->loadMissing('assignee:id,name,email,phone');

        return [
            'customer_id' => $customer->id,
            'assigned_to' => $customer->assigned_to,
            'assigned_staff' => $customer->assignee ? [
                'id' => $customer->assignee->id,
                'name' => $customer->assignee->name,
                'email' => $customer->assignee->email,
                'phone' => $customer->assignee->phone,
            ] : null,
            'billing_name' => $customer->name ?: trim(($customer->first_name ?? '').' '.($customer->last_name ?? '')),
            'billing_email' => $customer->email,
            'billing_phone' => $customer->phone,
            'billing_address' => $customer->billingAddress(),
            'currency' => null,
            'source_type' => 'customer',
            'source_id' => $customer->id,
            'module_key' => null,
            'items' => [],
        ];
    }

}
