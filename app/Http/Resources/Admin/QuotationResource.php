<?php

namespace App\Http\Resources\Admin;

use App\Services\DocumentCurrencyService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\URL;

class QuotationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, 'quotation_no' => $this->quotation_no, 'revision_no' => (int) $this->revision_no,
            'root_quotation_id' => $this->root_quotation_id, 'revised_from_id' => $this->revised_from_id,
            'superseded_at' => $this->superseded_at?->toISOString(), 'customer_type' => $this->customer_type,
            'customer_id' => $this->customer_id, 'lead_id' => $this->lead_id,
            'assigned_to' => $this->assigned_to,
            'billing_name' => $this->billing_name,
            'billing_email' => $this->billing_email, 'billing_phone' => $this->billing_phone,
            'billing_address' => $this->billing_address, 'reference_no' => $this->reference_no,
            'subject' => $this->subject, 'content' => $this->content,
            'proposal_id' => $this->proposal_id, 'module_key' => $this->module_key,
            'recommended_action' => 'invoice',
            'currency' => $this->currency,
            'currency_snapshot' => $this->currency_snapshot,
            'document_values' => app(DocumentCurrencyService::class)->displayValues($this->resource),
            'subtotal' => $this->subtotal,
            'discount_type' => $this->discount_type, 'discount_value' => $this->discount_value,
            'discount' => $this->discount, 'tax_type' => $this->tax_type, 'tax_value' => $this->tax_value,
            'tax' => $this->tax, 'additional_charge' => $this->additional_charge, 'round_off' => $this->round_off,
            'total' => $this->total, 'status' => $this->status,
            'issue_date' => $this->issue_date?->toDateString(), 'expiry_date' => $this->expiry_date?->toDateString(),
            'service_date' => $this->service_date?->toDateString(),
            'converted_invoice_id' => $this->converted_invoice_id,
            'review_url' => $this->whenLoaded('items', fn () => URL::signedRoute('quotations.public.show', ['quotation' => $this->id])),
            'internal_note' => $this->internal_note, 'terms' => $this->terms,
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($item) => [
                'id' => $item->id, 'title' => $item->title, 'description' => $item->description,
                'quantity' => $item->quantity, 'unit' => $item->unit, 'unit_price' => $item->unit_price,
                'discount_type' => $item->discount_type, 'discount_value' => $item->discount_value,
                'discount_amount' => $item->discount_amount, 'tax_type' => $item->tax_type,
                'tax_value' => $item->tax_value, 'tax_amount' => $item->tax_amount, 'total' => $item->total,
                'source_type' => $item->source_type, 'source_id' => $item->source_id,
            ])),
            'created_by' => $this->whenLoaded('creator', fn () => $this->creator?->name),
            'assignee' => $this->whenLoaded('assignee', fn () => $this->assignee ? [
                'id' => $this->assignee->id,
                'name' => $this->assignee->name,
            ] : null),
            'activities' => ActivityTimelineResource::collection($this->whenLoaded('activities')),
            'previous_revision' => $this->whenLoaded('revisedFrom', fn () => $this->revisedFrom ? [
                'id' => $this->revisedFrom->id, 'quotation_no' => $this->revisedFrom->quotation_no,
                'revision_no' => (int) $this->revisedFrom->revision_no, 'status' => $this->revisedFrom->status,
            ] : null),
            'next_revision' => $this->whenLoaded('nextRevision', fn () => $this->nextRevision ? [
                'id' => $this->nextRevision->id, 'quotation_no' => $this->nextRevision->quotation_no,
                'revision_no' => (int) $this->nextRevision->revision_no, 'status' => $this->nextRevision->status,
            ] : null),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
