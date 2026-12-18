<?php

namespace Modules\CRM\Services;

use App\Models\Invoice;
use App\Models\Proposal;
use App\Models\Quotation;
use App\Models\User;
use App\Support\PhoneNumber;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\CRM\Models\CrmCustomer;
use Modules\CRM\Models\CrmFollowUp;
use Modules\CRM\Models\CrmLead;
use Modules\CRM\Models\CrmPipelineStage;
use Throwable;

class CrmSalesAutomationService
{
    private const TRACKED_STATUSES = ['sent', 'viewed', 'accepted', 'rejected', 'expired'];

    private const STATUS_PHRASES = [
        'sent' => 'was sent to the customer',
        'viewed' => 'was opened by the customer',
        'accepted' => 'was accepted',
        'rejected' => 'was rejected',
        'expired' => 'has expired',
    ];

    private const RECOVERY_STATUSES = ['rejected', 'expired'];

    private const CLOSED_STATUSES = ['converted', 'won', 'lost'];

    private const CUSTOMER_PHONE_COLUMNS = ['phone', 'alternate_phone', 'whatsapp_number'];

    private const REVIEW_AUTOMATION_KEY = 'sales_conversion_review';

    private const RECOVERY_AUTOMATION_KEY = 'sales_document_recovery';

    public function __construct(
        private readonly CrmSettingsService $settings,
        private readonly CrmRecordService $records,
        private readonly CrmFollowUpAssignmentNotificationService $followUpAssignments,
    ) {}

    public function handleDocumentStatus(string $documentType, int $documentId, int $leadId, string $status): void
    {
        if (! in_array($status, self::TRACKED_STATUSES, true)) {
            return;
        }

        $lead = CrmLead::query()->find($leadId);

        if (! $lead) {
            return;
        }

        $label = $this->documentLabel($documentType, $documentId);

        if ($status === 'accepted' && $this->settings->salesWonTrigger() === 'accepted') {
            $this->addNote($lead, "{$label} ".self::STATUS_PHRASES['accepted'].'.');
            $this->convert($lead, "{$label} was accepted");

            return;
        }

        $stageName = $this->moveForward($lead, $this->settings->salesStageKey($status));
        $event = self::STATUS_PHRASES[$status];

        $this->addNote($lead, $stageName
            ? "{$label} {$event}. Lead moved to {$stageName}."
            : "{$label} {$event}.");

        if (in_array($status, self::RECOVERY_STATUSES, true)) {
            $this->requestRecovery($lead, $documentType, $documentId, "{$label} {$event}. Contact the customer about next steps.");
        }
    }

    public function handleInvoicePayment(int $invoiceId): void
    {
        $invoice = Invoice::query()->find($invoiceId, ['id', 'invoice_no', 'source_type', 'source_id']);
        $document = match ($invoice?->source_type) {
            Quotation::MORPH_CLASS => Quotation::query()->find($invoice->source_id, ['id', 'lead_id']),
            Proposal::MORPH_CLASS => Proposal::query()->find($invoice->source_id, ['id', 'lead_id']),
            default => null,
        };
        $lead = $document?->lead_id ? CrmLead::query()->find($document->lead_id) : null;

        if (! $lead) {
            return;
        }

        $this->addNote($lead, "Payment received on invoice {$invoice->invoice_no}.");

        if ($this->settings->salesWonTrigger() === 'payment') {
            $this->convert($lead, "Payment was received on invoice {$invoice->invoice_no}");
        }
    }

    /**
     * A stage only moves forward, so a later document never undoes progress made by hand.
     */
    private function moveForward(CrmLead $lead, ?string $stageKey): ?string
    {
        if (! $stageKey) {
            return null;
        }

        return DB::transaction(function () use ($lead, $stageKey): ?string {
            $lead = CrmLead::query()->lockForUpdate()->findOrFail($lead->id);
            $stages = CrmPipelineStage::query()
                ->where('entity_type', 'lead')
                ->whereIn('key', [$stageKey, $lead->status])
                ->get()
                ->keyBy('key');
            $target = $stages->get($stageKey);
            $current = $stages->get($lead->status);

            if (
                $this->isClosed($lead)
                || ! $target
                || $target->is_won
                || $target->is_lost
                || in_array($target->key, self::CLOSED_STATUSES, true)
                || ($current && $current->sort_order >= $target->sort_order)
            ) {
                return null;
            }

            $lead->update([
                'status' => $target->key,
                'sort_order' => $this->records->nextLeadSortOrder($target->key),
                'updated_by' => $this->actor()?->id,
            ]);

            return $target->name;
        });
    }

    private function convert(CrmLead $lead, string $reason): void
    {
        if ($lead->customer_id) {
            $this->records->linkSalesDocumentsToCustomer($lead->id, (int) $lead->customer_id);

            return;
        }

        if ($lead->status === 'lost') {
            $this->requestReview($lead, "{$reason}, but this lead is marked lost. Reopen and convert it if the sale is valid.");

            return;
        }

        [$customer, $isCertain] = $this->matchingCustomer($lead);

        if (! $isCertain) {
            $this->requestReview($lead, "{$reason}. A similar customer exists, so choose the right customer and convert this lead.");

            return;
        }

        try {
            $this->records->convertLead(
                $lead,
                // The saved number is passed because conversion compares it exactly, and +88017 and 017 are one phone.
                $customer ? array_filter(['existing_customer_id' => $customer->id, 'phone' => $customer->phone]) : [],
                $this->actor(),
                checkCustomerAccess: false,
            );
        } catch (Throwable $exception) {
            if (! $exception instanceof ValidationException) {
                report($exception);
            }

            $this->requestReview($lead, "{$reason}, but the lead could not be converted automatically. Convert it manually.");

            return;
        }

        $this->addNote($lead, "{$reason}. Lead converted to customer.");
    }

    /**
     * @return array{0: CrmCustomer|null, 1: bool} The customer to link, and whether that choice is safe without staff review.
     */
    private function matchingCustomer(CrmLead $lead): array
    {
        $email = trim((string) $lead->email);
        $phones = array_values(array_filter([$lead->phone, $lead->whatsapp_number], 'filled'));

        if ($email === '' && $phones === []) {
            return [null, true];
        }

        $matches = CrmCustomer::query()
            ->where(function ($query) use ($email, $phones): void {
                $query->when($email !== '', fn ($query) => $query->orWhere('email', $email));

                foreach ($phones as $phone) {
                    // Saved numbers can hold spaces or dashes, so this narrows by the ending and the exact check is below.
                    $ending = substr((string) preg_replace('/\D+/', '', (string) $phone), -6);

                    if ($ending !== '') {
                        foreach (self::CUSTOMER_PHONE_COLUMNS as $column) {
                            $query->orWhere($column, 'like', "%{$ending}%");
                        }
                    }
                }
            })
            ->limit(50)
            ->get(['id', 'email', ...self::CUSTOMER_PHONE_COLUMNS])
            ->filter(fn (CrmCustomer $customer): bool => ($email !== '' && strcasecmp($email, trim((string) $customer->email)) === 0)
                || collect($phones)->crossJoin(self::CUSTOMER_PHONE_COLUMNS)->contains(
                    fn (array $pair): bool => PhoneNumber::matches((string) $pair[0], $customer->{$pair[1]})
                ))
            ->values();

        if ($matches->isEmpty()) {
            return [null, true];
        }

        $customer = $matches->first();
        $emailMatches = $email !== '' && strcasecmp($email, trim((string) $customer->email)) === 0;
        $hasDifferentEmail = $email !== '' && filled($customer->email) && ! $emailMatches;

        return $matches->count() === 1 && ! $hasDifferentEmail
            ? [$customer, true]
            : [null, false];
    }

    private function requestReview(CrmLead $lead, string $description): void
    {
        $this->createFollowUp($lead, self::REVIEW_AUTOMATION_KEY, $description, now());
    }

    private function requestRecovery(CrmLead $lead, string $documentType, int $documentId, string $description): void
    {
        $hours = $this->settings->salesRecoveryFollowUpHours();
        $lead->refresh();

        if ($hours === 0 || $this->isClosed($lead) || $this->hasOtherLiveDocument($lead, $documentType, $documentId)) {
            return;
        }

        $this->createFollowUp($lead, self::RECOVERY_AUTOMATION_KEY, $description, now()->addHours($hours));
    }

    /**
     * Another live document means the sale is still moving, so nobody needs chasing yet.
     */
    private function hasOtherLiveDocument(CrmLead $lead, string $documentType, int $documentId): bool
    {
        $live = ['draft', 'sent', 'viewed', 'accepted'];

        return Quotation::query()
            ->where('lead_id', $lead->id)
            ->whereIn('status', [...$live, 'converted'])
            ->when($documentType === Quotation::DOCUMENT_TYPE, fn ($query) => $query->whereKeyNot($documentId))
            ->exists()
            || Proposal::query()
                ->where('lead_id', $lead->id)
                ->where(fn ($query) => $query->whereIn('status', $live)->orWhereNotNull('converted_invoice_id'))
                ->when($documentType === Proposal::DOCUMENT_TYPE, fn ($query) => $query->whereKeyNot($documentId))
                ->exists();
    }

    private function createFollowUp(CrmLead $lead, string $automationKey, string $description, CarbonInterface $followUpAt): void
    {
        $hasOpenFollowUp = CrmFollowUp::query()
            ->where('related_type', $lead->getMorphClass())
            ->where('related_id', $lead->id)
            ->where('status', 'pending')
            ->where('metadata->automation', $automationKey)
            ->exists();

        if ($hasOpenFollowUp) {
            return;
        }

        $actorId = $this->actor()?->id;
        $sendReminder = $followUpAt->isFuture() && $this->settings->followUpRemindersEnabled();
        $reminderOffset = $this->settings->followUpReminderOffsetMinutes();

        $followUp = CrmFollowUp::query()->create([
            'follow_up_type' => 'follow-up',
            'related_type' => $lead->getMorphClass(),
            'related_id' => $lead->id,
            'follow_up_at' => $followUpAt,
            'description' => $description,
            'status' => 'pending',
            'remind_at' => $sendReminder ? $followUpAt->copy()->subMinutes($reminderOffset) : null,
            'reminder_offset_minutes' => $sendReminder ? $reminderOffset : null,
            'reminder_channels' => $sendReminder ? $this->settings->followUpReminderChannels() : [],
            'assigned_to' => $lead->assigned_to,
            'created_by' => $actorId,
            'updated_by' => $actorId,
            'metadata' => [
                'automation' => $automationKey,
                'lead_id' => $lead->id,
            ],
        ]);

        if ($lead->assigned_to) {
            $this->followUpAssignments->send($followUp, $lead, (int) $lead->assigned_to, $actorId);
        }
    }

    private function addNote(CrmLead $lead, string $note): void
    {
        $lead->notes()->create([
            'note' => $note,
            'is_private' => true,
            'created_by' => $this->actor()?->id,
            'updated_by' => $this->actor()?->id,
        ]);
    }

    private function documentLabel(string $documentType, int $documentId): string
    {
        $number = $documentType === Quotation::DOCUMENT_TYPE
            ? Quotation::query()->whereKey($documentId)->value('quotation_no')
            : Proposal::query()->whereKey($documentId)->value('proposal_no');

        return trim(ucfirst($documentType).' '.$number);
    }

    private function isClosed(CrmLead $lead): bool
    {
        return $lead->converted_at !== null || in_array($lead->status, self::CLOSED_STATUSES, true);
    }

    /**
     * Customers can trigger these events from a public link or the portal; only staff are recorded as the actor.
     */
    private function actor(): ?User
    {
        $user = request()->user();

        return $user instanceof User && $user->user_type === 'admin' ? $user : null;
    }
}
