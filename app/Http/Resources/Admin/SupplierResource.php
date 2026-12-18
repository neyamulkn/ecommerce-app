<?php

namespace App\Http\Resources\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SupplierResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'supplier_no' => $this->supplier_no,
            'name' => $this->name,
            'type' => $this->type,
            'contact_person' => $this->contact_person,
            'phone' => $this->phone,
            'email' => $this->email,
            'address' => $this->address,
            'tax_no' => $this->tax_no,
            'currency' => $this->currency,
            'payment_terms_days' => $this->payment_terms_days,
            'bank_details' => $this->bank_details,
            'note' => $this->note,
            'status' => $this->status,
            'expenses_count' => $this->whenCounted('expenses'),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
