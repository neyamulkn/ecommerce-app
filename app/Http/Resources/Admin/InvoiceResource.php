<?php

namespace App\Http\Resources\Admin;

use App\Services\DocumentCurrencyService;
use App\Services\Modules\ModuleOptionService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class InvoiceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $source = $this->relationLoaded('source') ? $this->source : null;
        $relatedRecord = $source
            ? app(ModuleOptionService::class)->relatedRecordOptionFromModel($source)
            : null;
        $creator = $this->relationLoaded('creator') ? $this->creator : null;
        $issuedBy = $this->relationLoaded('issuedBy') ? $this->issuedBy : null;

        return [
            'id' => $this->id,
            'expense_summary' => $this->when($this->resource->getAttribute('expense_summary') !== null, fn () => $this->resource->getAttribute('expense_summary')),
            'invoice_no' => $this->invoice_no,
            'source_type' => $this->source_type,
            'source_id' => $this->source_id,
            'module_key' => $this->module_key,
            'source_reference' => $relatedRecord['label'] ?? null,
            'related_record' => $relatedRecord,
            'customer_id' => $this->customer_id,
            'billing_name' => $this->billing_name,
            'billing_email' => $this->billing_email,
            'billing_phone' => $this->billing_phone,
            'billing_address' => $this->billing_address,
            'display_billing_address' => $this->relationLoaded('customer')
                ? $this->displayBillingAddress()
                : $this->billing_address,
            'reference_no' => $this->reference_no,
            'currency' => $this->currency,
            'currency_snapshot' => $this->currency_snapshot,
            'document_values' => app(DocumentCurrencyService::class)->displayValues($this->resource),
            'subtotal' => $this->subtotal,
            'discount_type' => $this->discount_type,
            'discount_value' => $this->discount_value,
            'discount' => $this->discount,
            'tax_type' => $this->tax_type,
            'tax_value' => $this->tax_value,
            'tax' => $this->tax,
            'service_fee' => $this->service_fee,
            'additional_charge' => $this->additional_charge,
            'round_off' => $this->round_off,
            'total' => $this->total,
            'paid_amount' => $this->paid_amount,
            'due_amount' => in_array($this->status, ['cancelled', 'void'], true) ? 0 : $this->due_amount,
            'status' => $this->status,
            'payment_status' => $this->payment_status,
            'is_overdue' => ! in_array($this->status, ['cancelled', 'void'], true)
                && (float) $this->due_amount > 0
                && $this->due_date?->lt(today()),
            'issue_date' => $this->issue_date?->toDateString(),
            'due_date' => $this->due_date?->toDateString(),
            'paid_at' => $this->paid_at?->toISOString(),
            'payments_count' => $this->whenCounted('payments'),
            'issued_at' => $this->issued_at?->toISOString(),
            'issued_by' => $issuedBy?->name,
            'created_by' => $creator?->name,
            'note' => $this->note,
            'customer_note' => $this->customer_note,
            'internal_note' => $this->internal_note,
            'terms' => $this->terms,
            'meta' => $this->meta,
            'items' => InvoiceItemResource::collection($this->whenLoaded('items')),
            'payments' => PaymentTransactionResource::collection($this->whenLoaded('payments')),
            'attachments' => InvoiceAttachmentResource::collection($this->whenLoaded('attachments')),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
