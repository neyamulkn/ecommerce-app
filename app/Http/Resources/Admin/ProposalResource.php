<?php

namespace App\Http\Resources\Admin;

use App\Services\DocumentCurrencyService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\URL;

class ProposalResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, 'proposal_no' => $this->proposal_no, 'revision_no' => (int) $this->revision_no,
            'root_proposal_id' => $this->root_proposal_id, 'revised_from_id' => $this->revised_from_id,
            'customer_type' => $this->customer_type, 'customer_id' => $this->customer_id, 'lead_id' => $this->lead_id,
            'assigned_to' => $this->assigned_to,
            'billing_name' => $this->billing_name, 'billing_email' => $this->billing_email,
            'billing_phone' => $this->billing_phone, 'billing_address' => $this->billing_address,
            'reference_no' => $this->reference_no, 'title' => $this->title, 'content' => $this->content,
            'currency' => $this->currency,
            'currency_snapshot' => $this->currency_snapshot,
            'document_values' => app(DocumentCurrencyService::class)->displayValues($this->resource),
            'subtotal' => $this->subtotal,
            'discount_type' => $this->discount_type, 'discount_value' => $this->discount_value,
            'discount' => $this->discount, 'tax_type' => $this->tax_type, 'tax_value' => $this->tax_value,
            'tax' => $this->tax, 'additional_charge' => $this->additional_charge, 'total' => $this->total,
            'has_pricing' => $this->relationLoaded('items') ? $this->items->isNotEmpty() : (int) ($this->items_count ?? 0) > 0,
            'status' => $this->status, 'proposal_date' => $this->proposal_date?->toDateString(),
            'expiry_date' => $this->expiry_date?->toDateString(),
            'expected_start_date' => $this->expected_start_date?->toDateString(),
            'converted_quotation_id' => $this->converted_quotation_id,
            'converted_invoice_id' => $this->converted_invoice_id,
            'superseded_at' => $this->superseded_at?->toISOString(),
            'internal_note' => $this->internal_note, 'terms' => $this->terms,
            'review_url' => $this->whenLoaded('items', fn () => URL::signedRoute('proposals.public.show', ['proposal' => $this->id])),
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
                'id' => $this->revisedFrom->id, 'proposal_no' => $this->revisedFrom->proposal_no,
                'revision_no' => (int) $this->revisedFrom->revision_no, 'status' => $this->revisedFrom->status,
            ] : null),
            'next_revision' => $this->whenLoaded('nextRevision', fn () => $this->nextRevision ? [
                'id' => $this->nextRevision->id, 'proposal_no' => $this->nextRevision->proposal_no,
                'revision_no' => (int) $this->nextRevision->revision_no, 'status' => $this->nextRevision->status,
            ] : null),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
