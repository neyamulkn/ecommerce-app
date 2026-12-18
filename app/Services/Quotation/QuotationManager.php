<?php

namespace App\Services\Quotation;

use App\Models\ActivityTimeline;
use App\Models\Invoice;
use App\Models\Proposal;
use App\Models\Quotation;
use App\Models\QuotationItem;
use App\Services\ActivityTimelineService;
use App\Services\CurrencyService;
use App\Services\DocumentCurrencyService;
use App\Services\FinanceSettingsService;
use App\Services\Invoice\CommercialItemCalculator;
use App\Services\Invoice\InvoiceManager;
use App\Services\Proposal\ProposalItemCatalogService;
use App\Support\UniqueIdGenerator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\ValidationException;
use Spatie\LaravelPdf\Facades\Pdf;

class QuotationManager
{
    public function __construct(
        private readonly CommercialItemCalculator $itemCalculator,
        private readonly ActivityTimelineService $timeline,
        private readonly CurrencyService $currencies,
        private readonly DocumentCurrencyService $documentCurrencies,
        private readonly FinanceSettingsService $financeSettings,
        private readonly InvoiceManager $invoices,
        private readonly ProposalItemCatalogService $itemCatalog,
    ) {}

    public function save(?Quotation $quotation, array $data, ?int $userId, ?Proposal $sourceProposal = null): Quotation
    {
        return DB::transaction(function () use ($quotation, $data, $userId, $sourceProposal): Quotation {
            $isNew = $quotation === null;
            if ($quotation && $quotation->status !== 'draft') {
                throw ValidationException::withMessages(['status' => 'Only draft quotations can be edited. Create a revision to change a sent quotation.']);
            }

            $data = $this->documentCurrencies->prepare($data, $quotation ?? $sourceProposal);

            $totals = $this->itemCalculator->totals(
                items: $data['items'],
                additionalCharge: (float) ($data['additional_charge'] ?? 0),
                roundOff: (float) ($data['round_off'] ?? 0),
                discountType: $data['discount_type'],
                discountValue: (float) $data['discount_value'],
                taxType: $data['tax_type'],
                taxValue: (float) $data['tax_value'],
            );

            $quotation ??= new Quotation([
                'quotation_no' => UniqueIdGenerator::generate(
                    table: 'sales_documents', column: 'quotation_no', prefix: $this->financeSettings->prefix('quotation'), length: 5,
                    strategy: UniqueIdGenerator::DATE_SEQUENCE, dateFormat: 'Y', key: 'quotations.quotation_no',
                ),
                'created_by' => $userId,
            ]);

            $quotation->fill([
                'customer_type' => $data['customer_type'],
                'customer_id' => $data['customer_type'] === 'existing' ? $data['customer_id'] : null,
                'lead_id' => $data['customer_type'] === 'lead' ? $data['lead_id'] : null,
                'assigned_to' => $data['assigned_to'] ?? null,
                'billing_name' => $data['billing_name'],
                'billing_email' => $data['billing_email'] ?? null,
                'billing_phone' => $data['billing_phone'] ?? null,
                'billing_address' => $data['billing_address'] ?? null,
                'reference_no' => $data['reference_no'] ?? null,
                'subject' => filled($data['subject'] ?? null) ? trim($data['subject']) : data_get($data, 'items.0.title'),
                'content' => $data['content'] ?? null,
                'proposal_id' => $data['proposal_id'] ?? $quotation->proposal_id,
                'module_key' => $data['module_key'],
                'currency' => $data['currency'],
                'currency_snapshot' => $data['currency_snapshot'],
                'subtotal' => $totals['subtotal'],
                'discount_type' => $data['discount_type'], 'discount_value' => $data['discount_value'],
                'discount' => $totals['discount'], 'tax_type' => $data['tax_type'],
                'tax_value' => $data['tax_value'], 'tax' => $totals['tax'],
                'additional_charge' => $data['additional_charge'] ?? 0,
                'round_off' => $data['round_off'] ?? 0, 'total' => $totals['total'],
                'issue_date' => $data['quotation_date'], 'expiry_date' => $data['expiry_date'] ?? null,
                'service_date' => $data['service_date'] ?? null,
                'customer_note' => null,
                'internal_note' => $data['internal_note'] ?? null,
                'terms' => array_key_exists('terms', $data)
                    ? $data['terms']
                    : ($isNew ? ($this->financeSettings->quotationDefaults()['terms'] ?: null) : $quotation->terms),
            ]);

            if ($data['action'] === 'issue') {
                $quotation->status = 'sent';
                $quotation->sent_at ??= now();
            }
            $quotation->save();

            if ($isNew) {
                $this->financeSettings->storeDocumentTermsAsDefaultIfEmpty('quotation', $quotation->terms);
            }

            $this->replaceItems($quotation, $totals['items']);
            $this->recordActivity(
                $quotation,
                $isNew ? 'quotation.created' : 'quotation.updated',
                $isNew ? 'Quotation created' : 'Quotation updated',
                $userId,
                ['status' => $quotation->status, 'total' => (float) $quotation->total],
            );
            if ($data['action'] === 'issue') {
                $this->recordActivity($quotation, 'quotation.sent', 'Quotation marked as sent', $userId);
            }

            return $quotation->refresh();
        });
    }

    public function changeStatus(Quotation $quotation, string $status, ?int $userId = null): Quotation
    {
        if (in_array($quotation->status, ['sent', 'viewed'], true) && $quotation->expiry_date?->isBefore(today())) {
            $quotation->forceFill(['status' => 'expired'])->save();
            $this->recordActivity($quotation, 'quotation.expired', 'Quotation expired', $userId);
            throw ValidationException::withMessages(['status' => 'This quotation has expired. Update its validity date before recording a decision.']);
        }

        $allowed = match ($status) {
            'sent' => ['draft'], 'accepted', 'rejected' => ['sent', 'viewed'], default => [],
        };
        if (! in_array($quotation->status, $allowed, true)) {
            throw ValidationException::withMessages(['status' => "This quotation cannot be marked {$status} from its current status."]);
        }

        $quotation->forceFill([
            'status' => $status,
            "{$status}_at" => now(),
        ])->save();
        $this->recordActivity(
            $quotation,
            "quotation.{$status}",
            'Quotation '.str($status)->headline()->lower(),
            $userId,
            ['status' => $status],
        );

        return $quotation->refresh();
    }

    public function sendByEmail(Quotation $quotation, string $email, ?int $userId = null): Quotation
    {
        if (! in_array($quotation->status, ['draft', 'sent', 'viewed'], true)) {
            throw ValidationException::withMessages(['status' => 'Only draft or sent quotations can be emailed.']);
        }

        $quotation->loadMissing('items');
        $siteSettings = site_settings('site_settings', [], null, true);
        $companyName = data_get($siteSettings, 'company_legal_name')
            ?: data_get($siteSettings, 'site_name', config('app.name'));
        $revisionLabel = (int) $quotation->revision_no > 0 ? " (Revision {$quotation->revision_no})" : '';
        $subject = "Quotation {$quotation->quotation_no}{$revisionLabel} from {$companyName}";
        $reviewUrl = $this->publicReviewUrl($quotation);
        $html = view('emails.quotation', compact('quotation', 'companyName', 'reviewUrl'))->render();
        $pdf = Pdf::view('pdf.quotation', compact('quotation'))->driver('dompdf');

        Mail::html($html, function ($message) use ($email, $subject, $quotation, $pdf): void {
            $message
                ->to($email)
                ->subject($subject)
                ->attachData(base64_decode($pdf->base64()), $quotation->quotation_no.'.pdf', [
                    'mime' => 'application/pdf',
                ]);
        });

        $quotation->forceFill([
            'status' => 'sent',
            'sent_at' => now(),
            'billing_email' => $email,
        ])->save();
        $this->recordActivity($quotation, 'quotation.emailed', 'Quotation emailed', $userId, ['email' => $email]);

        return $quotation->refresh();
    }

    public function extendValidity(Quotation $quotation, string $expiryDate, ?int $userId = null): Quotation
    {
        if (! in_array($quotation->status, ['draft', 'sent', 'viewed', 'expired'], true)) {
            throw ValidationException::withMessages(['status' => 'Only open or expired quotations can have their validity extended.']);
        }

        $oldExpiryDate = $quotation->expiry_date?->toDateString();
        $quotation->forceFill([
            'expiry_date' => $expiryDate,
            'status' => $quotation->status === 'expired' ? 'sent' : $quotation->status,
        ])->save();
        $this->recordActivity($quotation, 'quotation.validity_extended', 'Quotation validity updated', $userId, [
            'old_expiry_date' => $oldExpiryDate,
            'expiry_date' => $expiryDate,
        ]);

        return $quotation->refresh();
    }

    public function expireDueQuotations(): int
    {
        $count = 0;
        Quotation::query()
            ->whereIn('status', ['sent', 'viewed'])
            ->whereNotNull('expiry_date')
            ->whereDate('expiry_date', '<', now(business_timezone())->toDateString())
            ->select(['id', 'quotation_no', 'expiry_date', 'lead_id'])
            ->chunkById(100, function ($quotations) use (&$count): void {
                foreach ($quotations as $quotation) {
                    $updated = Quotation::query()->whereKey($quotation->id)->whereIn('status', ['sent', 'viewed'])
                        ->update(['status' => 'expired', 'updated_at' => now()]);
                    if (! $updated) {
                        continue;
                    }

                    $quotation->status = 'expired';
                    $this->recordActivity($quotation, 'quotation.expired', 'Quotation expired', null, [
                        'expiry_date' => $quotation->expiry_date?->toDateString(),
                    ]);
                    $quotation->announceStatusForLead();
                    $count++;
                }
            });

        return $count;
    }

    public function formDefaults(): array
    {
        return $this->financeSettings->quotationDefaults();
    }

    public function currencyOptions(): array
    {
        return $this->currencies->options();
    }

    public function createRevision(Quotation $quotation, ?int $userId): Quotation
    {
        return DB::transaction(function () use ($quotation, $userId): Quotation {
            $quotation = Quotation::query()->with('items')->lockForUpdate()->findOrFail($quotation->id);
            $existingRevision = $quotation->nextRevision()->first();
            if ($existingRevision) {
                return $existingRevision->load('items');
            }
            if (! in_array($quotation->status, ['sent', 'viewed', 'accepted', 'rejected', 'expired'], true)) {
                throw ValidationException::withMessages([
                    'status' => $quotation->status === 'draft'
                        ? 'Edit this draft directly instead of creating a revision.'
                        : 'This quotation cannot be revised from its current status.',
                ]);
            }

            $rootId = $quotation->root_quotation_id ?: $quotation->id;
            $revisionNo = (int) Quotation::query()
                ->withTrashed()
                ->where(fn ($query) => $query
                    ->whereKey($rootId)
                    ->orWhere('root_quotation_id', $rootId))
                ->max('revision_no') + 1;
            $rootNumber = Quotation::query()->whereKey($rootId)->value('quotation_no') ?: $quotation->quotation_no;
            $rootNumber = preg_replace('/-R\d+$/i', '', $rootNumber);
            $validityDays = $quotation->issue_date && $quotation->expiry_date
                ? max(1, $quotation->issue_date->diffInDays($quotation->expiry_date))
                : 7;
            $issueDate = today();

            $revision = $quotation->replicate([
                'quotation_no', 'revision_no', 'root_quotation_id', 'revised_from_id', 'status',
                'superseded_from_status', 'converted_invoice_id', 'sent_at', 'accepted_at',
                'rejected_at', 'converted_at', 'superseded_at', 'created_by',
            ]);
            $revision->forceFill([
                'quotation_no' => "{$rootNumber}-R{$revisionNo}",
                'revision_no' => $revisionNo,
                'root_quotation_id' => $rootId,
                'revised_from_id' => $quotation->id,
                'status' => 'draft',
                'issue_date' => $issueDate,
                'expiry_date' => $issueDate->copy()->addDays($validityDays),
                'service_date' => $quotation->service_date?->isBefore($issueDate) ? null : $quotation->service_date,
                'created_by' => $userId,
            ])->save();

            $now = now();
            $revision->items()->insert($quotation->items->values()->map(fn ($item, $index) => [
                'sales_document_id' => $revision->id, 'document_type' => Quotation::DOCUMENT_TYPE,
                'source_type' => $item->source_type,
                'source_id' => $item->source_id,
                'title' => $item->title,
                'description' => $item->description,
                'quantity' => $item->quantity,
                'unit' => $item->unit,
                'unit_price' => $item->unit_price,
                'discount_type' => $item->discount_type,
                'discount_value' => $item->discount_value,
                'discount_amount' => $item->discount_amount,
                'tax_type' => $item->tax_type,
                'tax_value' => $item->tax_value,
                'tax_amount' => $item->tax_amount,
                'total' => $item->total,
                'sort_order' => $index,
                'created_at' => $now,
                'updated_at' => $now,
            ])->all());

            $previousStatus = $quotation->status;
            $quotation->forceFill([
                'status' => 'superseded',
                'superseded_from_status' => $previousStatus,
                'superseded_at' => now(),
            ])->save();
            $this->recordActivity($quotation, 'quotation.superseded', 'Quotation superseded by a new revision', $userId, [
                'revision_id' => $revision->id,
                'revision_no' => $revisionNo,
                'revision_quotation_no' => $revision->quotation_no,
            ]);
            $this->recordActivity($revision, 'quotation.revision_created', "Revision {$revisionNo} created", $userId, [
                'previous_quotation_id' => $quotation->id,
                'previous_quotation_no' => $quotation->quotation_no,
            ]);

            return $revision->refresh()->load('items');
        });
    }

    public function cancel(Quotation $quotation, string $reason, ?int $userId = null): Quotation
    {
        return DB::transaction(function () use ($quotation, $reason, $userId): Quotation {
            $quotation = Quotation::query()->lockForUpdate()->findOrFail($quotation->id);

            if (! in_array($quotation->status, ['sent', 'viewed', 'accepted', 'rejected', 'expired'], true)) {
                throw ValidationException::withMessages([
                    'status' => 'Only an issued, decided, or expired quotation can be cancelled.',
                ]);
            }

            if ($quotation->converted_invoice_id) {
                throw ValidationException::withMessages([
                    'status' => 'A converted quotation cannot be cancelled. Manage the invoice instead.',
                ]);
            }

            $previousStatus = $quotation->status;
            $quotation->forceFill(['status' => 'cancelled'])->save();
            $this->recordActivity($quotation, 'quotation.cancelled', 'Quotation cancelled', $userId, [
                'previous_status' => $previousStatus,
                'reason' => trim($reason),
            ]);

            return $quotation->refresh();
        });
    }

    public function bulkAction(array $payload, ?int $userId = null): array
    {
        $action = $payload['action'];
        $ids = array_values(array_unique($payload['selection']['ids']));
        $quotations = Quotation::query()->whereKey($ids)->get();
        $processed = 0;

        foreach ($quotations as $quotation) {
            $eligible = match ($action) {
                'cancel' => in_array($quotation->status, ['sent', 'viewed', 'accepted', 'rejected', 'expired'], true)
                    && ! $quotation->converted_invoice_id,
                'delete' => in_array($quotation->status, ['draft', 'cancelled'], true),
                default => false,
            };

            if (! $eligible) {
                continue;
            }

            if ($action === 'cancel') {
                $this->cancel($quotation, $payload['values']['reason'], $userId);
            } else {
                $this->deletePermanently($quotation, $userId);
            }
            $processed++;
        }

        return [
            'action' => $action,
            'requested_count' => count($ids),
            'processed_count' => $processed,
            'skipped_count' => count($ids) - $processed,
        ];
    }

    public function deletePermanently(Quotation $quotation, ?int $userId = null): void
    {
        DB::transaction(function () use ($quotation, $userId): void {
            $quotation = Quotation::query()->with(['revisedFrom', 'nextRevision'])->lockForUpdate()->findOrFail($quotation->id);

            if (! in_array($quotation->status, ['draft', 'cancelled'], true)) {
                throw ValidationException::withMessages(['status' => 'Cancel this quotation before deleting it permanently.']);
            }

            if ($quotation->revisedFrom && ! $quotation->nextRevision) {
                $previous = Quotation::query()->lockForUpdate()->findOrFail($quotation->revised_from_id);
                $previous->forceFill([
                    'status' => $previous->superseded_from_status ?: 'sent',
                    'superseded_from_status' => null,
                    'superseded_at' => null,
                ])->save();
                $this->recordActivity($previous, 'quotation.revision_discarded', 'Draft revision discarded; previous quotation restored', $userId, [
                    'discarded_revision_id' => $quotation->id,
                    'discarded_revision_no' => $quotation->revision_no,
                ]);
            }

            if ($quotation->revised_from_id) {
                $quotation->delete();

                return;
            }

            $quotation->forceDelete();
        });
    }

    public function convertToInvoice(Quotation $quotation, array $data, ?int $userId): Invoice
    {
        return DB::transaction(function () use ($quotation, $data, $userId): Invoice {
            $quotation = Quotation::query()->with('items')->lockForUpdate()->findOrFail($quotation->id);
            if ($quotation->converted_invoice_id) {
                return $quotation->convertedInvoice()->firstOrFail();
            }
            if ($quotation->status !== 'accepted') {
                throw ValidationException::withMessages(['status' => 'Accept the quotation before converting it to an invoice.']);
            }
            $invoice = Invoice::query()->create([
                'invoice_no' => $this->invoices->nextInvoiceNo(),
                'source_type' => Quotation::MORPH_CLASS, 'source_id' => $quotation->id,
                'module_key' => $quotation->module_key,
                'customer_id' => $quotation->customer_id, 'billing_name' => $quotation->billing_name,
                'billing_email' => $quotation->billing_email, 'billing_phone' => $quotation->billing_phone,
                'billing_address' => $quotation->billing_address, 'reference_no' => $quotation->quotation_no,
                'currency' => $quotation->currency, 'currency_snapshot' => $quotation->currency_snapshot, 'subtotal' => $quotation->subtotal,
                'discount_type' => $quotation->discount_type, 'discount_value' => $quotation->discount_value,
                'discount' => $quotation->discount, 'tax_type' => $quotation->tax_type,
                'tax_value' => $quotation->tax_value, 'tax' => $quotation->tax,
                'additional_charge' => $quotation->additional_charge, 'round_off' => $quotation->round_off,
                'total' => $quotation->total, 'paid_amount' => 0, 'due_amount' => $quotation->total,
                'status' => 'draft', 'payment_status' => 'unpaid', 'issue_date' => $data['invoice_date'],
                'due_date' => $data['due_date'], 'created_by' => $userId,
                'customer_note' => null, 'internal_note' => $quotation->internal_note,
                'terms' => $quotation->terms,
            ]);
            $now = now();
            $invoice->items()->insert($quotation->items->values()->map(fn ($item, $index) => [
                'invoice_id' => $invoice->id, 'source_item_type' => QuotationItem::MORPH_CLASS,
                'source_item_id' => $item->id, 'title' => $item->title, 'description' => $item->description,
                'module_key' => $this->itemCatalog->moduleKeyForSourceType($item->source_type) ?? $quotation->module_key,
                'quantity' => $item->quantity, 'unit_price' => $item->unit_price,
                'discount_type' => $item->discount_type, 'discount_value' => $item->discount_value,
                'discount' => $item->discount_amount, 'tax' => $item->tax_amount,
                'service_fee' => 0, 'total' => $item->total, 'sort_order' => $index,
                'meta' => json_encode([
                    'unit' => $item->unit,
                    'catalog_source_type' => $item->source_type,
                    'catalog_source_id' => $item->source_id,
                ]),
                'created_at' => $now, 'updated_at' => $now,
            ])->all());

            if ($data['action'] === 'issue') {
                $invoice = $this->invoices->markSent($invoice, $userId);
            }

            if ($data['receive_payment'] ?? false) {
                $payment = $data['payment'];
                $this->invoices->recordPayment($invoice, [
                    'amount' => (float) $payment['amount'],
                    'method' => $payment['method'],
                    'method_info' => data_get($payment, 'meta.payment_details.method_info'),
                    'reference_no' => $payment['reference_no'] ?? null,
                    'paid_at' => $payment['date'],
                    'received_by' => $userId,
                    'note' => $payment['note'] ?? null,
                    'meta' => $payment['meta'] ?? null,
                ]);
                $invoice = $invoice->refresh();
            }

            $quotation->forceFill(['status' => 'converted', 'converted_invoice_id' => $invoice->id, 'converted_at' => now()])->save();
            $this->recordActivity($quotation, 'quotation.converted', 'Quotation converted to invoice', $userId, [
                'invoice_id' => $invoice->id,
                'invoice_no' => $invoice->invoice_no,
            ]);

            return $invoice->refresh();
        });
    }

    public function recordPublicView(Quotation $quotation, array $context = []): void
    {
        if ($quotation->status === 'sent') {
            $quotation->forceFill(['status' => 'viewed'])->save();
        }
        if ($quotation->activities()->where('event_key', 'quotation.public_viewed')->exists()) {
            return;
        }

        $this->recordActivity(
            $quotation,
            'quotation.public_viewed',
            'Customer link opened',
            null,
            $context,
            ActivityTimeline::VISIBILITY_CUSTOMER,
        );
    }

    public function recordCustomerDecision(Quotation $quotation, string $decision, ?string $comment, array $context = []): Quotation
    {
        if (! in_array($decision, ['accepted', 'rejected'], true)) {
            throw ValidationException::withMessages(['decision' => 'Choose a valid quotation decision.']);
        }

        $quotation = DB::transaction(function () use ($quotation, $decision, $comment, $context): Quotation {
            $quotation = Quotation::query()->lockForUpdate()->findOrFail($quotation->id);

            if (in_array($quotation->status, ['sent', 'viewed'], true) && $quotation->expiry_date?->isBefore(today())) {
                $quotation->forceFill(['status' => 'expired'])->save();
                $this->recordActivity($quotation, 'quotation.expired', 'Quotation expired', null);

                return $quotation->refresh();
            }
            if ($quotation->status === $decision) {
                return $quotation->refresh();
            }
            if (! in_array($quotation->status, ['sent', 'viewed'], true)) {
                throw ValidationException::withMessages(['decision' => 'This quotation is no longer awaiting a customer decision.']);
            }

            $quotation->forceFill([
                'status' => $decision,
                "{$decision}_at" => now(),
            ])->save();
            $this->recordActivity(
                $quotation,
                "quotation.customer_{$decision}",
                $decision === 'accepted' ? 'Customer accepted quotation' : 'Customer rejected quotation',
                null,
                [...$context, 'note' => $comment],
                ActivityTimeline::VISIBILITY_CUSTOMER,
            );

            return $quotation->refresh();
        });

        if ($quotation->status === 'expired') {
            throw ValidationException::withMessages(['decision' => 'This quotation has expired and can no longer be accepted or rejected.']);
        }

        return $quotation;
    }

    public function publicReviewUrl(Quotation $quotation): string
    {
        return URL::signedRoute('quotations.public.show', ['quotation' => $quotation->id]);
    }

    private function replaceItems(Quotation $quotation, array $items): void
    {
        $quotation->items()->delete();
        $now = now();
        $quotation->items()->insert(collect(array_values($items))->map(fn ($item, $index) => [
            'sales_document_id' => $quotation->id, 'document_type' => Quotation::DOCUMENT_TYPE, 'source_type' => $item['source_type'] ?? null,
            'source_id' => $item['source_id'] ?? null,
            'title' => $item['title'], 'description' => $item['description'] ?? null,
            'quantity' => $item['quantity'], 'unit' => $item['unit'], 'unit_price' => $item['unit_price'],
            'discount_type' => $item['discount_type'], 'discount_value' => $item['discount_value'],
            'discount_amount' => $item['discount_amount'], 'tax_type' => $item['tax_type'],
            'tax_value' => $item['tax_value'], 'tax_amount' => $item['tax_amount'], 'total' => $item['total'],
            'sort_order' => $index, 'created_at' => $now, 'updated_at' => $now,
        ])->all());
    }

    private function recordActivity(
        Quotation $quotation,
        string $event,
        string $title,
        ?int $userId,
        array $data = [],
        string $visibility = ActivityTimeline::VISIBILITY_INTERNAL,
    ): void {
        $this->timeline->record(
            $event,
            $quotation,
            moduleKey: 'finance',
            title: $title,
            userId: $userId,
            group: 'sales',
            type: 'quotation',
            data: $data,
            icon: 'FileCheck2',
            color: 'sky',
            visibility: $visibility,
        );
    }
}
