<?php

namespace App\Http\Resources\Admin;

use App\Services\Modules\ModuleOptionService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PaymentTransactionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $receiver = $this->relationLoaded('receiver')
            ? $this->receiver
            : ($this->relationLoaded('causer') ? $this->causer : null);

        $source = $this->relationLoaded('source') ? $this->source : null;
        $relatedRecord = $source
            ? app(ModuleOptionService::class)->relatedRecordOptionFromModel($source)
            : null;
        $invoice = $this->relationLoaded('invoice') ? $this->invoice : null;
        $expense = $this->relationLoaded('expense') ? $this->expense : null;
        $expenseCategory = $expense?->relationLoaded('items')
            ? $expense->items->first()?->category?->name
            : null;
        $originalPayment = $this->relationLoaded('originalPayment') ? $this->originalPayment : null;
        $customer = $this->relationLoaded('customer') ? $this->customer : null;
        $refundedAmount = $this->relationLoaded('refunds')
            ? (float) $this->refunds->where('status', 'completed')->sum('amount')
            : (float) ($this->refunded_amount ?? 0);
        $refundableAmount = in_array($this->type, ['payment', 'deposit'], true)
            && $this->status === 'completed'
            && ! $this->expense_id
            ? max(0, round((float) $this->amount - $refundedAmount, 2))
            : 0;

        $customerName = $customer?->name
            ?? data_get($source, 'customer_name')
            ?? $invoice?->billing_name
            ?? $expense?->supplier_name
            ?? $expense?->paid_to;

        return [
            'id' => $this->id,
            'payment_no' => $this->payment_no,
            'original_payment_id' => $this->original_payment_id,
            'original_payment_no' => $originalPayment?->payment_no,
            'source_type' => $this->source_type,
            'source_id' => $this->source_id,
            'source_reference' => $relatedRecord['label'] ?? null,
            'related_record' => $relatedRecord,
            'invoice_id' => $this->invoice_id,
            'invoice_no' => $invoice?->invoice_no,
            'expense_id' => $this->expense_id,
            'expense_no' => $expense?->expense_no,
            'module_key' => $this->module_key,
            'customer_id' => $this->customer_id,
            'customer_name' => $customerName,
            'type' => $this->type,
            'display_type' => $this->type === 'expense_payment' && $expenseCategory
                ? $expenseCategory
                : null,
            'direction' => $this->direction,
            'amount' => $this->amount,
            'currency' => $this->currency,
            'method' => $this->method,
            'method_info' => $this->method_info ?? data_get($this->meta, 'payment_details.method_info'),
            'refund_destination' => $this->type === 'refund'
                ? ($this->method_info ?? data_get($this->meta, 'refund_destination'))
                : null,
            'settlement_mode' => $this->type === 'refund' ? data_get($this->meta, 'settlement_mode', 'manual') : null,
            'status' => $this->status,
            'reference_no' => $this->reference_no,
            'reference' => $this->reference_no,
            'gateway_transaction_id' => $this->gateway_transaction_id,
            'gateway_response' => $this->gateway_response,
            'note' => $this->note,
            'meta' => $this->meta,
            'received_by' => $this->received_by,
            'receiver' => $receiver?->name,
            'causer' => $receiver?->name,
            'voidable' => $this->status === 'completed'
                && in_array($this->type, ['payment', 'deposit', 'expense_payment'], true)
                && $refundedAmount <= 0
                && data_get($this->meta, 'source') !== 'online_payment',
            'refunded_amount' => $refundedAmount,
            'refundable_amount' => $refundableAmount,
            'refundable' => $refundableAmount > 0,
            'refund_status' => $refundedAmount <= 0
                ? 'not_refunded'
                : ($refundableAmount > 0 ? 'partially_refunded' : 'refunded'),
            'paid_at' => $this->paid_at?->toISOString(),
            'created_at' => $this->created_at?->toISOString(),
            'attachments' => $this->whenLoaded('attachments', fn () => $this->attachments->map(fn ($file) => [
                'id' => $file->id,
                'media_id' => $file->media_id,
                'name' => $file->media?->original_name,
                'url' => $file->media?->url,
            ])),
        ];
    }
}
