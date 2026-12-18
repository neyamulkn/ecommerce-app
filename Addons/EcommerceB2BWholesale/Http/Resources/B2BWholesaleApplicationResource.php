<?php

namespace Addons\EcommerceB2BWholesale\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class B2BWholesaleApplicationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'application_number' => $this->application_number,
            'customer' => $this->whenLoaded('customer', fn () => $this->customer ? [
                'id' => $this->customer->id,
                'name' => $this->customer->name,
                'email' => $this->customer->email,
                'phone' => $this->customer->phone,
                'company_name' => $this->customer->company_name,
            ] : null),
            'requested_group' => $this->whenLoaded('requestedGroup', fn () => $this->requestedGroup ? [
                'id' => $this->requestedGroup->id,
                'name' => $this->requestedGroup->name,
            ] : null),
            'approved_profile_id' => $this->approved_profile_id,
            'company_name' => $this->company_name,
            'business_type' => $this->business_type,
            'company_registration_no' => $this->company_registration_no,
            'trade_license_no' => $this->trade_license_no,
            'tax_no' => $this->tax_no,
            'website' => $this->website,
            'country_id' => $this->country_id,
            'country' => $this->country,
            'state' => $this->state,
            'city' => $this->city,
            'address' => $this->address,
            'expected_monthly_purchase' => $this->expected_monthly_purchase !== null ? (float) $this->expected_monthly_purchase : null,
            'business_details' => $this->business_details,
            'status' => $this->status,
            'review_note' => $this->review_note,
            'documents' => $this->whenLoaded('documents', fn () => $this->documents->map(fn ($document) => [
                'id' => $document->id,
                'type' => $document->document_type,
                'file_name' => $document->file_name,
                'mime_type' => $document->mime_type,
                'file_size' => $document->file_size,
            ])->values()),
            'submitted_at' => $this->submitted_at?->toISOString(),
            'reviewed_at' => $this->reviewed_at?->toISOString(),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
