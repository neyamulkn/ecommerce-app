<?php

namespace App\Http\Resources\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QuotationListResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'quotation_no' => $this->quotation_no,
            'revision_no' => (int) $this->revision_no,
            'customer_type' => $this->customer_type,
            'customer_id' => $this->customer_id,
            'billing_name' => $this->billing_name,
            'subject' => $this->subject,
            'currency' => $this->currency,
            'total' => $this->total,
            'status' => $this->status,
            'issue_date' => $this->issue_date?->toDateString(),
            'expiry_date' => $this->expiry_date?->toDateString(),
            'service_date' => $this->service_date?->toDateString(),
            'converted_invoice_id' => $this->converted_invoice_id,
            'assigned_to' => $this->assigned_to,
            'assigned_staff_name' => $this->whenLoaded('assignee', fn () => $this->assignee?->name),
        ];
    }
}
