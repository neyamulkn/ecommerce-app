<?php

namespace App\Services\Sales;

use App\Models\User;
use App\Services\Invoice\InvoiceSourceResolver;
use App\Services\Modules\ModuleOptionService;
use App\Support\AddressFormatter;
use Illuminate\Validation\ValidationException;

class SalesRecipientResolver
{
    public function __construct(
        private readonly InvoiceSourceResolver $invoiceSources,
        private readonly ModuleOptionService $moduleRecords,
    ) {}

    public function leadSourceAvailable(): bool
    {
        return $this->moduleRecords->hasRecordSource('crm', 'lead');
    }

    public function resolve(string $sourceType, int $sourceId, ?User $viewer = null): array
    {
        if ($sourceType === 'customer') {
            return $this->invoiceSources->resolve('customer', $sourceId, $viewer);
        }

        if ($sourceType !== 'lead' || ! $this->leadSourceAvailable()) {
            throw ValidationException::withMessages([
                'source_type' => 'The selected recipient type is unavailable.',
            ]);
        }

        $lead = $this->moduleRecords->findRelatedRecord('lead', $sourceId, $viewer);

        if (! $lead) {
            throw ValidationException::withMessages([
                'source_id' => 'The selected lead could not be found.',
            ]);
        }

        $lead->loadMissing('assignedStaff:id,name,email,phone');

        return [
            'customer_id' => null,
            'lead_id' => (int) $lead->getKey(),
            'assigned_to' => $lead->assigned_to,
            'assigned_staff' => $lead->assignedStaff ? [
                'id' => $lead->assignedStaff->id,
                'name' => $lead->assignedStaff->name,
                'email' => $lead->assignedStaff->email,
                'phone' => $lead->assignedStaff->phone,
            ] : null,
            'billing_name' => $lead->name ?: $lead->company_name,
            'billing_email' => $lead->email,
            'billing_phone' => $lead->phone,
            'billing_address' => AddressFormatter::format([
                'address' => $lead->address,
                'city' => $lead->city,
                'state' => $lead->state,
                'country' => $lead->country,
            ]),
        ];
    }
}
