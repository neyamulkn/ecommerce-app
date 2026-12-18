<?php

namespace App\Services\Proposal;

use App\Models\ActivityTimeline;
use App\Models\Invoice;
use App\Models\Proposal;
use App\Models\ProposalItem;
use App\Models\Quotation;
use App\Models\User;
use App\Services\ActivityTimelineService;
use App\Services\CurrencyService;
use App\Services\DocumentCurrencyService;
use App\Services\FinanceSettingsService;
use App\Services\Invoice\CommercialItemCalculator;
use App\Services\Invoice\InvoiceManager;
use App\Services\Quotation\QuotationManager;
use App\Services\Sales\SalesRecipientResolver;
use App\Support\UniqueIdGenerator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\ValidationException;
use Spatie\LaravelPdf\Facades\Pdf;

class ProposalManager
{
    public function __construct(
        private readonly CommercialItemCalculator $itemCalculator,
        private readonly ActivityTimelineService $timeline,
        private readonly CurrencyService $currencies,
        private readonly DocumentCurrencyService $documentCurrencies,
        private readonly FinanceSettingsService $financeSettings,
        private readonly SalesRecipientResolver $recipients,
        private readonly InvoiceManager $invoices,
        private readonly QuotationManager $quotations,
        private readonly ProposalItemCatalogService $itemCatalog,
    ) {}

    public function leadSourceAvailable(): bool
    {
        return $this->recipients->leadSourceAvailable();
    }

    public function recipientPrefill(string $sourceType, int $sourceId, ?User $viewer = null): array
    {
        return $this->recipients->resolve($sourceType, $sourceId, $viewer);
    }

    public function save(?Proposal $proposal, array $data, ?int $userId): Proposal
    {
        return DB::transaction(function () use ($proposal, $data, $userId): Proposal {
            $isNew = $proposal === null;
            if ($proposal && $proposal->status !== 'draft') {
                throw ValidationException::withMessages([
                    'status' => 'Only draft proposals can be edited. Create a revision to change a sent proposal.',
                ]);
            }

            $data = $this->documentCurrencies->prepare($data, $proposal);

            $hasPricing = count($data['items']) > 0;
            $totals = $this->itemCalculator->totals(
                $data['items'],
                $hasPricing ? (float) ($data['additional_charge'] ?? 0) : 0,
                roundOff: $hasPricing ? (float) ($data['round_off'] ?? 0) : 0,
                discountType: $data['discount_type'],
                discountValue: $hasPricing ? (float) $data['discount_value'] : 0,
                taxType: $data['tax_type'],
                taxValue: $hasPricing ? (float) $data['tax_value'] : 0,
            );

            $proposal ??= new Proposal([
                'proposal_no' => UniqueIdGenerator::generate(
                    table: 'sales_documents', column: 'proposal_no', prefix: $this->financeSettings->prefix('proposal'), length: 5,
                    strategy: UniqueIdGenerator::DATE_SEQUENCE, dateFormat: 'Y', key: 'proposals.proposal_no',
                ),
                'created_by' => $userId,
            ]);

            $proposal->fill([
                'customer_type' => $data['customer_type'],
                'customer_id' => $data['customer_type'] === 'existing' ? $data['customer_id'] : null,
                'lead_id' => $data['lead_id'] ?? null,
                'assigned_to' => $data['assigned_to'] ?? null,
                'billing_name' => $data['billing_name'],
                'billing_email' => $data['billing_email'] ?? null,
                'billing_phone' => $data['billing_phone'] ?? null,
                'billing_address' => $data['billing_address'] ?? null,
                'reference_no' => $data['reference_no'] ?? null,
                'title' => trim($data['title']),
                'content' => $data['content'],
                'currency' => $data['currency'],
                'currency_snapshot' => $data['currency_snapshot'],
                'subtotal' => $totals['subtotal'],
                'discount_type' => $data['discount_type'],
                'discount_value' => $hasPricing ? $data['discount_value'] : 0,
                'discount' => $totals['discount'],
                'tax_type' => $data['tax_type'],
                'tax_value' => $hasPricing ? $data['tax_value'] : 0,
                'tax' => $totals['tax'],
                'additional_charge' => $totals['additional_charge'],
                'round_off' => $data['round_off'] ?? 0,
                'total' => $totals['total'],
                'proposal_date' => $data['proposal_date'],
                'expiry_date' => $data['expiry_date'],
                'expected_start_date' => $data['expected_start_date'] ?? null,
                'customer_note' => null,
                'internal_note' => $data['internal_note'] ?? null,
                'terms' => $data['terms'] ?? null,
            ]);

            if ($data['action'] === 'issue') {
                $proposal->status = 'sent';
                $proposal->sent_at ??= now();
            }
            $proposal->save();

            if ($isNew) {
                $this->financeSettings->storeDocumentTermsAsDefaultIfEmpty('proposal', $proposal->terms);
            }

            $this->replaceItems($proposal, $totals['items']);
            $this->recordActivity(
                $proposal,
                $isNew ? 'proposal.created' : 'proposal.updated',
                $isNew ? 'Proposal created' : 'Proposal updated',
                $userId,
                ['status' => $proposal->status, 'total' => (float) $proposal->total],
            );
            if ($data['action'] === 'issue') {
                $this->recordActivity($proposal, 'proposal.sent', 'Proposal marked as sent', $userId);
            }

            return $proposal->refresh();
        });
    }

    public function changeStatus(Proposal $proposal, string $status, ?int $userId = null): Proposal
    {
        if (in_array($proposal->status, ['sent', 'viewed'], true) && $proposal->expiry_date?->isBefore(today())) {
            $proposal->forceFill(['status' => 'expired'])->save();
            $this->recordActivity($proposal, 'proposal.expired', 'Proposal expired', $userId);
            throw ValidationException::withMessages(['status' => 'This proposal has expired. Update its validity before recording a decision.']);
        }

        $allowed = match ($status) {
            'sent' => ['draft'], 'accepted', 'rejected' => ['sent', 'viewed'], default => [],
        };
        if (! in_array($proposal->status, $allowed, true)) {
            throw ValidationException::withMessages(['status' => "This proposal cannot be marked {$status} from its current status."]);
        }

        $proposal->forceFill(['status' => $status, "{$status}_at" => now()])->save();
        $this->recordActivity($proposal, "proposal.{$status}", 'Proposal '.str($status)->headline()->lower(), $userId);

        return $proposal->refresh();
    }

    public function sendByEmail(Proposal $proposal, string $email, ?int $userId = null): Proposal
    {
        if (! in_array($proposal->status, ['draft', 'sent', 'viewed'], true)) {
            throw ValidationException::withMessages(['status' => 'Only draft or sent proposals can be emailed.']);
        }

        $proposal->loadMissing('items');
        $settings = site_settings('site_settings', [], null, true);
        $companyName = data_get($settings, 'company_legal_name') ?: data_get($settings, 'site_name', config('app.name'));
        $revisionLabel = $proposal->revision_no > 0 ? " (Revision {$proposal->revision_no})" : '';
        $subject = "Proposal {$proposal->proposal_no}{$revisionLabel} from {$companyName}";
        $reviewUrl = $this->publicReviewUrl($proposal);
        $html = view('emails.proposal', compact('proposal', 'companyName', 'reviewUrl'))->render();
        $pdf = Pdf::view('pdf.proposal', compact('proposal'))->driver('dompdf');

        Mail::html($html, function ($message) use ($email, $subject, $proposal, $pdf): void {
            $message->to($email)->subject($subject)
                ->attachData(base64_decode($pdf->base64()), $proposal->proposal_no.'.pdf', ['mime' => 'application/pdf']);
        });

        $proposal->forceFill(['status' => 'sent', 'sent_at' => now(), 'billing_email' => $email])->save();
        $this->recordActivity($proposal, 'proposal.emailed', 'Proposal emailed', $userId, ['email' => $email]);

        return $proposal->refresh();
    }

    public function extendValidity(Proposal $proposal, string $expiryDate, ?int $userId = null): Proposal
    {
        if (! in_array($proposal->status, ['draft', 'sent', 'viewed', 'expired'], true)) {
            throw ValidationException::withMessages(['status' => 'Only open or expired proposals can have their validity updated.']);
        }

        $oldDate = $proposal->expiry_date?->toDateString();
        $proposal->forceFill([
            'expiry_date' => $expiryDate,
            'status' => $proposal->status === 'expired' ? 'sent' : $proposal->status,
        ])->save();
        $this->recordActivity($proposal, 'proposal.validity_extended', 'Proposal validity updated', $userId, [
            'old_expiry_date' => $oldDate, 'expiry_date' => $expiryDate,
        ]);

        return $proposal->refresh();
    }

    public function createRevision(Proposal $proposal, ?int $userId): Proposal
    {
        return DB::transaction(function () use ($proposal, $userId): Proposal {
            $proposal = Proposal::query()->with('items')->lockForUpdate()->findOrFail($proposal->id);
            if ($existing = $proposal->nextRevision()->first()) {
                return $existing->load('items');
            }
            if (! in_array($proposal->status, ['sent', 'viewed', 'accepted', 'rejected', 'expired'], true)) {
                throw ValidationException::withMessages(['status' => $proposal->status === 'draft'
                    ? 'Edit this draft directly instead of creating a revision.'
                    : 'This proposal cannot be revised from its current status.']);
            }

            $rootId = $proposal->root_proposal_id ?: $proposal->id;
            $revisionNo = (int) Proposal::query()->withTrashed()
                ->where(fn ($query) => $query->whereKey($rootId)->orWhere('root_proposal_id', $rootId))
                ->max('revision_no') + 1;
            $rootNumber = Proposal::query()->whereKey($rootId)->value('proposal_no') ?: $proposal->proposal_no;
            $rootNumber = preg_replace('/-R\d+$/i', '', $rootNumber);
            $validityDays = $proposal->proposal_date && $proposal->expiry_date
                ? max(1, $proposal->proposal_date->diffInDays($proposal->expiry_date))
                : $this->financeSettings->proposalDefaults()['validity_days'];
            $date = today();

            $revision = $proposal->replicate([
                'proposal_no', 'revision_no', 'root_proposal_id', 'revised_from_id', 'status',
                'superseded_from_status', 'converted_quotation_id', 'sent_at', 'accepted_at',
                'rejected_at', 'converted_at', 'superseded_at', 'created_by',
            ]);
            $revision->forceFill([
                'proposal_no' => "{$rootNumber}-R{$revisionNo}", 'revision_no' => $revisionNo,
                'root_proposal_id' => $rootId, 'revised_from_id' => $proposal->id, 'status' => 'draft',
                'proposal_date' => $date, 'expiry_date' => $date->copy()->addDays($validityDays),
                'expected_start_date' => $proposal->expected_start_date?->isBefore($date) ? null : $proposal->expected_start_date,
                'created_by' => $userId,
            ])->save();
            $this->copyItems($proposal, $revision);

            $previousStatus = $proposal->status;
            $proposal->forceFill(['status' => 'superseded', 'superseded_from_status' => $previousStatus, 'superseded_at' => now()])->save();
            $this->recordActivity($proposal, 'proposal.superseded', 'Proposal superseded by a new revision', $userId, [
                'revision_id' => $revision->id, 'revision_no' => $revisionNo,
            ]);
            $this->recordActivity($revision, 'proposal.revision_created', "Revision {$revisionNo} created", $userId, [
                'previous_proposal_id' => $proposal->id, 'previous_proposal_no' => $proposal->proposal_no,
            ]);

            return $revision->refresh()->load('items');
        });
    }

    public function cancel(Proposal $proposal, string $reason, ?int $userId = null): Proposal
    {
        return DB::transaction(function () use ($proposal, $reason, $userId): Proposal {
            $proposal = Proposal::query()->lockForUpdate()->findOrFail($proposal->id);

            if (! in_array($proposal->status, ['sent', 'viewed', 'accepted', 'rejected', 'expired'], true)) {
                throw ValidationException::withMessages([
                    'status' => 'Only an issued, decided, or expired proposal can be cancelled.',
                ]);
            }

            if ($proposal->converted_quotation_id) {
                throw ValidationException::withMessages([
                    'status' => 'A proposal that has been converted to a quotation cannot be cancelled.',
                ]);
            }

            $previousStatus = $proposal->status;
            $proposal->forceFill(['status' => 'cancelled'])->save();
            $this->recordActivity($proposal, 'proposal.cancelled', 'Proposal cancelled', $userId, [
                'previous_status' => $previousStatus,
                'reason' => trim($reason),
            ]);

            return $proposal->refresh();
        });
    }

    public function bulkAction(array $payload, ?int $userId = null): array
    {
        $action = $payload['action'];
        $ids = array_values(array_unique($payload['selection']['ids']));
        $proposals = Proposal::query()->whereKey($ids)->get();
        $processed = 0;

        foreach ($proposals as $proposal) {
            $eligible = match ($action) {
                'cancel' => in_array($proposal->status, ['sent', 'viewed', 'accepted', 'rejected', 'expired'], true)
                    && ! $proposal->converted_quotation_id,
                'delete' => in_array($proposal->status, ['draft', 'cancelled'], true),
                default => false,
            };

            if (! $eligible) {
                continue;
            }

            if ($action === 'cancel') {
                $this->cancel($proposal, $payload['values']['reason'], $userId);
            } else {
                $this->deletePermanently($proposal, $userId);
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

    public function deletePermanently(Proposal $proposal, ?int $userId = null): void
    {
        DB::transaction(function () use ($proposal, $userId): void {
            $proposal = Proposal::query()->with(['revisedFrom', 'nextRevision'])->lockForUpdate()->findOrFail($proposal->id);

            if (! in_array($proposal->status, ['draft', 'cancelled'], true)) {
                throw ValidationException::withMessages(['status' => 'Cancel this proposal before deleting it permanently.']);
            }

            if ($proposal->revisedFrom && ! $proposal->nextRevision) {
                $previous = Proposal::query()->lockForUpdate()->findOrFail($proposal->revised_from_id);
                $previous->forceFill([
                    'status' => $previous->superseded_from_status ?: 'sent',
                    'superseded_from_status' => null, 'superseded_at' => null,
                ])->save();
                $this->recordActivity($previous, 'proposal.revision_discarded', 'Proposal revision removed; previous proposal restored', $userId);
            }

            if ($proposal->revised_from_id) {
                $proposal->delete();

                return;
            }

            $proposal->forceDelete();
        });
    }

    public function convertToQuotation(Proposal $proposal, array $data, ?int $userId): Quotation
    {
        return DB::transaction(function () use ($proposal, $data, $userId): Quotation {
            $proposal = Proposal::query()->with('items')->lockForUpdate()->findOrFail($proposal->id);
            if ($proposal->converted_quotation_id) {
                return $proposal->convertedQuotation()->firstOrFail();
            }
            if ($proposal->converted_invoice_id) {
                throw ValidationException::withMessages([
                    'status' => 'This proposal has already been converted directly to an invoice.',
                ]);
            }
            if ($proposal->status !== 'accepted') {
                throw ValidationException::withMessages(['status' => 'Accept the proposal before converting it to a quotation.']);
            }
            if ($proposal->items->isEmpty()) {
                throw ValidationException::withMessages(['items' => 'Add pricing items before converting this proposal to a quotation.']);
            }

            $pricing = $this->documentCurrencies->forDisplay($proposal);
            $quotation = $this->quotations->save(null, [
                'customer_type' => $proposal->customer_type,
                'customer_id' => $proposal->customer_id,
                'lead_id' => $proposal->lead_id,
                'assigned_to' => $proposal->assigned_to,
                'billing_name' => $proposal->billing_name,
                'billing_email' => $proposal->billing_email,
                'billing_phone' => $proposal->billing_phone,
                'billing_address' => $proposal->billing_address,
                'reference_no' => $proposal->proposal_no,
                'subject' => $proposal->title,
                'content' => $proposal->content,
                'proposal_id' => $proposal->id,
                'module_key' => $this->itemCatalog->fulfilmentModuleKey($proposal->lead_id, $pricing->items),
                'currency' => $pricing->currency,
                'exchange_rate' => $proposal->currency_snapshot['rate'] ?? 1,
                'exchange_rate_date' => $proposal->currency_snapshot['date'] ?? now(business_timezone())->toDateString(),
                'quotation_date' => $data['quotation_date'],
                'expiry_date' => $data['expiry_date'],
                'service_date' => $proposal->expected_start_date?->toDateString(),
                'items' => $pricing->items->map(fn ($item) => [
                    'title' => $item->title, 'description' => $item->description,
                    'quantity' => $item->quantity, 'unit' => $item->unit, 'unit_price' => $item->unit_price,
                    'discount_type' => $item->discount_type, 'discount_value' => $item->discount_value,
                    'tax_type' => $item->tax_type, 'tax_value' => $item->tax_value,
                    'source_type' => $item->source_type, 'source_id' => $item->source_id,
                ])->all(),
                'discount_type' => $proposal->discount_type,
                'discount_value' => $pricing->discount_value,
                'tax_type' => $proposal->tax_type,
                'tax_value' => $pricing->tax_value,
                'additional_charge' => $pricing->additional_charge,
                'round_off' => $pricing->round_off ?? 0,
                'action' => $data['action'],
                'customer_note' => null,
                'internal_note' => $proposal->internal_note,
                'terms' => $proposal->terms,
            ], $userId, $proposal);

            $proposal->forceFill([
                'status' => 'converted', 'converted_quotation_id' => $quotation->id, 'converted_at' => now(),
            ])->save();
            $this->recordActivity($proposal, 'proposal.converted', 'Proposal converted to quotation', $userId, [
                'quotation_id' => $quotation->id, 'quotation_no' => $quotation->quotation_no,
            ]);

            return $quotation;
        });
    }

    public function createQuotationFromProposal(Proposal $proposal, array $data, ?int $userId): Quotation
    {
        return DB::transaction(function () use ($proposal, $data, $userId): Quotation {
            $proposal = Proposal::query()->lockForUpdate()->findOrFail($proposal->id);

            if ($proposal->converted_quotation_id) {
                return $proposal->convertedQuotation()->firstOrFail();
            }
            if ($proposal->converted_invoice_id) {
                throw ValidationException::withMessages([
                    'status' => 'This proposal has already been converted directly to an invoice.',
                ]);
            }
            if ($proposal->status !== 'accepted') {
                throw ValidationException::withMessages([
                    'status' => 'Accept the proposal before creating a quotation.',
                ]);
            }

            $quotation = $this->quotations->save(null, array_replace($data, [
                'customer_type' => $proposal->customer_type,
                'customer_id' => $proposal->customer_id,
                'lead_id' => $proposal->lead_id,
                'assigned_to' => $proposal->assigned_to,
                'billing_name' => $proposal->billing_name,
                'billing_email' => $proposal->billing_email,
                'billing_phone' => $proposal->billing_phone,
                'billing_address' => $proposal->billing_address,
                'reference_no' => $proposal->proposal_no,
                'subject' => filled($data['subject'] ?? null) ? $data['subject'] : $proposal->title,
                'content' => filled($data['content'] ?? null) ? $data['content'] : $proposal->content,
                'proposal_id' => $proposal->id,
                'currency' => $data['currency'] ?? $proposal->currency_snapshot['currency'] ?? $proposal->currency,
                'exchange_rate' => $data['exchange_rate'] ?? $proposal->currency_snapshot['rate'] ?? 1,
            ]), $userId);

            $proposal->forceFill([
                'status' => 'converted',
                'converted_quotation_id' => $quotation->id,
                'converted_at' => now(),
            ])->save();
            $this->recordActivity($proposal, 'proposal.converted', 'Proposal converted to quotation', $userId, [
                'quotation_id' => $quotation->id,
                'quotation_no' => $quotation->quotation_no,
            ]);

            return $quotation;
        });
    }

    public function convertToInvoice(Proposal $proposal, array $data, ?int $userId): Invoice
    {
        return DB::transaction(function () use ($proposal, $data, $userId): Invoice {
            $proposal = Proposal::query()->with('items')->lockForUpdate()->findOrFail($proposal->id);

            if ($proposal->converted_invoice_id) {
                return $proposal->convertedInvoice()->firstOrFail();
            }

            if ($proposal->converted_quotation_id) {
                throw ValidationException::withMessages([
                    'status' => 'Create the invoice from the converted quotation.',
                ]);
            }

            if ($proposal->status !== 'accepted' || $proposal->items->isEmpty()) {
                throw ValidationException::withMessages([
                    'status' => 'An accepted proposal with pricing is required.',
                ]);
            }

            $moduleKey = $this->itemCatalog->fulfilmentModuleKey($proposal->lead_id, $proposal->items);
            $items = $proposal->items->values()->map(fn ($item, $index) => [
                'source_item_type' => ProposalItem::MORPH_CLASS,
                'source_item_id' => $item->id,
                'module_key' => $this->itemCatalog->moduleKeyForSourceType($item->source_type) ?? $moduleKey,
                'item_type' => 'service',
                'title' => $item->title,
                'description' => $item->description,
                'quantity' => $item->quantity,
                'unit_price' => $item->unit_price,
                'discount_type' => $item->discount_type,
                'discount_value' => $item->discount_value,
                'discount' => $item->discount_amount,
                'tax' => $item->tax_amount,
                'service_fee' => 0,
                'total' => $item->total,
                'sort_order' => $index,
                'meta' => [
                    'unit' => $item->unit,
                    'catalog_source_type' => $item->source_type,
                    'catalog_source_id' => $item->source_id,
                ],
            ])->all();

            $invoice = $this->invoices->createForSource($proposal, [
                'module_key' => $moduleKey,
                'customer_id' => $proposal->customer_id,
                'billing_name' => $proposal->billing_name,
                'billing_email' => $proposal->billing_email,
                'billing_phone' => $proposal->billing_phone,
                'billing_address' => $proposal->billing_address,
                'reference_no' => $proposal->proposal_no,
                'currency' => $proposal->currency,
                'currency_snapshot' => $proposal->currency_snapshot,
                'subtotal' => $proposal->subtotal,
                'discount_type' => $proposal->discount_type,
                'discount_value' => $proposal->discount_value,
                'discount' => $proposal->discount,
                'tax_type' => $proposal->tax_type,
                'tax_value' => $proposal->tax_value,
                'tax' => $proposal->tax,
                'additional_charge' => $proposal->additional_charge,
                'round_off' => $proposal->round_off,
                'total' => $proposal->total,
                'status' => 'draft',
                'issue_date' => $data['invoice_date'],
                'due_date' => $data['due_date'],
                'customer_note' => null,
                'internal_note' => $proposal->internal_note,
                'terms' => $proposal->terms,
                'meta' => ['source' => 'proposal_conversion'],
            ], $items, $userId);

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

            $proposal->forceFill([
                'status' => 'converted',
                'converted_invoice_id' => $invoice->id,
                'converted_at' => now(),
            ])->save();

            $this->recordActivity($proposal, 'proposal.converted', 'Proposal converted directly to invoice', $userId, [
                'invoice_id' => $invoice->id,
                'invoice_no' => $invoice->invoice_no,
            ]);

            return $invoice->refresh();
        });
    }

    public function expireDueProposals(): int
    {
        $count = 0;
        Proposal::query()->whereIn('status', ['sent', 'viewed'])->whereDate('expiry_date', '<', today())
            ->select(['id', 'proposal_no', 'expiry_date', 'lead_id'])->chunkById(100, function ($proposals) use (&$count): void {
                foreach ($proposals as $proposal) {
                    if (! Proposal::query()->whereKey($proposal->id)->whereIn('status', ['sent', 'viewed'])->update(['status' => 'expired', 'updated_at' => now()])) {
                        continue;
                    }
                    $proposal->status = 'expired';
                    $this->recordActivity($proposal, 'proposal.expired', 'Proposal expired', null);
                    $proposal->announceStatusForLead();
                    $count++;
                }
            });

        return $count;
    }

    public function formDefaults(): array
    {
        return $this->financeSettings->proposalDefaults();
    }

    public function currencyOptions(): array
    {
        return $this->currencies->options();
    }

    public function recordPublicView(Proposal $proposal, array $context = []): void
    {
        if ($proposal->status === 'sent') {
            $proposal->forceFill(['status' => 'viewed'])->save();
        }
        if (! $proposal->activities()->where('event_key', 'proposal.public_viewed')->exists()) {
            $this->recordActivity($proposal, 'proposal.public_viewed', 'Customer link opened', null, $context, ActivityTimeline::VISIBILITY_CUSTOMER);
        }
    }

    public function recordCustomerDecision(Proposal $proposal, string $decision, ?string $comment, array $context = []): Proposal
    {
        if (! in_array($decision, ['accepted', 'rejected'], true)) {
            throw ValidationException::withMessages(['decision' => 'Choose a valid proposal decision.']);
        }

        $proposal = DB::transaction(function () use ($proposal, $decision, $comment, $context): Proposal {
            $proposal = Proposal::query()->lockForUpdate()->findOrFail($proposal->id);
            if (in_array($proposal->status, ['sent', 'viewed'], true) && $proposal->expiry_date?->isBefore(today())) {
                $proposal->forceFill(['status' => 'expired'])->save();
                $this->recordActivity($proposal, 'proposal.expired', 'Proposal expired', null);

                return $proposal->refresh();
            }
            if ($proposal->status === $decision) {
                return $proposal->refresh();
            }
            if (! in_array($proposal->status, ['sent', 'viewed'], true)) {
                throw ValidationException::withMessages(['decision' => 'This proposal is no longer awaiting a customer decision.']);
            }
            $proposal->forceFill(['status' => $decision, "{$decision}_at" => now()])->save();
            $this->recordActivity($proposal, "proposal.customer_{$decision}",
                $decision === 'accepted' ? 'Customer accepted proposal' : 'Customer rejected proposal',
                null, [...$context, 'note' => $comment], ActivityTimeline::VISIBILITY_CUSTOMER);

            return $proposal->refresh();
        });

        if ($proposal->status === 'expired') {
            throw ValidationException::withMessages(['decision' => 'This proposal has expired and can no longer be accepted or rejected.']);
        }

        return $proposal;
    }

    public function publicReviewUrl(Proposal $proposal): string
    {
        return URL::signedRoute('proposals.public.show', ['proposal' => $proposal->id]);
    }

    private function replaceItems(Proposal $proposal, array $items): void
    {
        $proposal->items()->delete();
        $now = now();
        $proposal->items()->insert(collect(array_values($items))->map(fn ($item, $index) => [
            'sales_document_id' => $proposal->id, 'document_type' => Proposal::DOCUMENT_TYPE, 'source_type' => $item['source_type'] ?? null,
            'source_id' => $item['source_id'] ?? null,
            'title' => $item['title'], 'description' => $item['description'] ?? null,
            'quantity' => $item['quantity'], 'unit' => $item['unit'], 'unit_price' => $item['unit_price'],
            'discount_type' => $item['discount_type'], 'discount_value' => $item['discount_value'],
            'discount_amount' => $item['discount_amount'], 'tax_type' => $item['tax_type'],
            'tax_value' => $item['tax_value'], 'tax_amount' => $item['tax_amount'], 'total' => $item['total'],
            'sort_order' => $index, 'created_at' => $now, 'updated_at' => $now,
        ])->all());
    }

    private function copyItems(Proposal $source, Proposal $target): void
    {
        $now = now();
        $target->items()->insert($source->items->values()->map(fn ($item, $index) => [
            'sales_document_id' => $target->id, 'document_type' => Proposal::DOCUMENT_TYPE, 'source_type' => $item->source_type, 'source_id' => $item->source_id,
            'title' => $item->title, 'description' => $item->description,
            'quantity' => $item->quantity, 'unit' => $item->unit, 'unit_price' => $item->unit_price,
            'discount_type' => $item->discount_type, 'discount_value' => $item->discount_value,
            'discount_amount' => $item->discount_amount, 'tax_type' => $item->tax_type,
            'tax_value' => $item->tax_value, 'tax_amount' => $item->tax_amount, 'total' => $item->total,
            'sort_order' => $index, 'created_at' => $now, 'updated_at' => $now,
        ])->all());
    }

    private function recordActivity(
        Proposal $proposal,
        string $event,
        string $title,
        ?int $userId,
        array $data = [],
        string $visibility = ActivityTimeline::VISIBILITY_INTERNAL,
    ): void {
        $this->timeline->record($event, $proposal, moduleKey: 'sales', title: $title, userId: $userId,
            group: 'sales', type: 'proposal', data: $data, icon: 'BriefcaseBusiness', color: 'violet', visibility: $visibility);
    }
}
