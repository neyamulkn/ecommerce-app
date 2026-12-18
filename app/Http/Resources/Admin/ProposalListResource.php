<?php

namespace App\Http\Resources\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProposalListResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'proposal_no' => $this->proposal_no,
            'revision_no' => (int) $this->revision_no,
            'customer_type' => $this->customer_type,
            'customer_id' => $this->customer_id,
            'billing_name' => $this->billing_name,
            'title' => $this->title,
            'currency' => $this->currency,
            'total' => $this->total,
            'status' => $this->status,
            'proposal_date' => $this->proposal_date?->toDateString(),
            'expiry_date' => $this->expiry_date?->toDateString(),
            'converted_quotation_id' => $this->converted_quotation_id,
            'converted_invoice_id' => $this->converted_invoice_id,
            'assigned_to' => $this->assigned_to,
            'assigned_staff_name' => $this->whenLoaded('assignee', fn () => $this->assignee?->name),
        ];
    }
}
