<?php

namespace App\Http\Resources\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class InvoiceItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'invoice_id' => $this->invoice_id,
            'expense_id' => $this->expense_id,
            'source_item_type' => $this->source_item_type,
            'source_item_id' => $this->source_item_id,
            'module_key' => $this->module_key,
            'item_type' => $this->item_type,
            'title' => $this->title,
            'description' => $this->description,
            'quantity' => $this->quantity,
            'unit' => data_get($this->meta, 'unit', 'Item'),
            'unit_price' => $this->unit_price,
            'discount_type' => $this->discount_type,
            'discount_value' => $this->discount_value,
            'source_type' => data_get($this->meta, 'catalog_source_type'),
            'source_id' => data_get($this->meta, 'catalog_source_id'),
            'discount' => $this->discount,
            'tax' => $this->tax,
            'service_fee' => $this->service_fee,
            'total' => $this->total,
            'sort_order' => $this->sort_order,
            'meta' => $this->meta,
        ];
    }
}
