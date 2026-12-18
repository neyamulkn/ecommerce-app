<?php

namespace App\Http\Resources\Admin;

use App\Services\Modules\ModuleOptionService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ExpenseResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $source = $this->relationLoaded('source') ? $this->source : null;
        $relatedRecord = $source ? app(ModuleOptionService::class)->relatedRecordOptionFromModel($source) : null;
        $billedInvoice = $this->relationLoaded('billedItem') ? $this->billedItem?->invoice : null;
        $activeInvoice = $billedInvoice && ! in_array($billedInvoice->status, ['cancelled', 'void'], true) ? $billedInvoice : null;

        return [
            'id' => $this->id, 'expense_no' => $this->expense_no, 'module_key' => $this->module_key,
            'source_type' => $this->source_type, 'source_id' => $this->source_id,
            'customer_id' => $this->customer_id,
            'is_billable' => (bool) $this->is_billable, 'charge_amount' => $this->charge_amount,
            'billing_status' => ! $this->is_billable ? 'Not Charged' : ($activeInvoice ? 'Added to Invoice' : ($this->status === 'approved' ? 'Ready to Invoice' : ($this->status === 'draft' ? 'Draft Expense' : 'Cancelled'))),
            'billed_invoice' => $activeInvoice ? ['id' => $activeInvoice->id, 'invoice_no' => $activeInvoice->invoice_no, 'status' => $activeInvoice->status] : null,
            'source_reference' => $relatedRecord['label'] ?? null,
            'related_record' => $relatedRecord,
            'supplier_id' => $this->supplier_id, 'supplier_name' => $this->supplier_name, 'paid_to' => $this->paid_to,
            'supplier' => $this->whenLoaded('supplier', fn () => [
                'id' => $this->supplier?->id, 'supplier_no' => $this->supplier?->supplier_no,
                'name' => $this->supplier?->name, 'type' => $this->supplier?->type,
            ]),
            'reference_no' => $this->reference_no, 'expense_date' => $this->expense_date?->toDateString(),
            'due_date' => $this->due_date?->toDateString(), 'currency' => $this->currency,
            'subtotal' => $this->subtotal, 'discount_type' => $this->discount_type, 'discount_value' => $this->discount_value,
            'discount_amount' => $this->discount_amount, 'tax_type' => $this->tax_type, 'tax_value' => $this->tax_value,
            'tax_amount' => $this->tax_amount, 'additional_charge' => $this->additional_charge, 'round_off' => $this->round_off,
            'total_amount' => $this->total_amount, 'paid_amount' => $this->paid_amount,
            'due_amount' => in_array($this->status, ['cancelled', 'void'], true) ? 0 : $this->due_amount,
            'status' => $this->status, 'payment_status' => $this->payment_status, 'internal_note' => $this->internal_note,
            'is_overdue' => $this->status === 'approved'
                && (float) $this->due_amount > 0
                && $this->due_date?->lt(today()),
            'created_by' => $this->created_by, 'creator' => $this->whenLoaded('creator', fn () => $this->creator?->name),
            'approved_by' => $this->approved_by, 'approver' => $this->whenLoaded('approver', fn () => $this->approver?->name),
            'approved_at' => $this->approved_at?->toISOString(),
            'payments_count' => $this->whenCounted('payments'),
            'completed_payments_count' => $this->whenCounted('completed_payments'),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($item) => [
                'id' => $item->id, 'category_id' => $item->category_id, 'category_name' => $item->category?->name,
                'is_other' => (bool) $item->category?->is_other, 'item_name' => $item->item_name,
                'description' => $item->description, 'quantity' => $item->quantity, 'unit_price' => $item->unit_price,
                'total_amount' => $item->total_amount,
            ])),
            'payments' => PaymentTransactionResource::collection($this->whenLoaded('payments')),
            'attachments' => $this->whenLoaded('attachments', fn () => $this->attachments->map(fn ($file) => [
                'id' => $file->id, 'media_id' => $file->media_id, 'name' => $file->media?->original_name, 'mime_type' => $file->media?->mime_type, 'size' => $file->media?->size_bytes,
                'url' => $file->media?->url,
            ])),
            'created_at' => $this->created_at?->toISOString(), 'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
