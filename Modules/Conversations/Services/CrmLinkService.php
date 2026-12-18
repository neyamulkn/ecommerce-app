<?php

namespace Modules\Conversations\Services;

use App\Contracts\Integrations\LeadGateway;
use App\Models\Customer;
use App\Models\InstalledPackage;
use App\Models\User;
use App\PackageManager\Services\PackageServiceProviderLoader;
use App\Support\ModuleStatus;
use Illuminate\Contracts\Foundation\Application;
use Modules\Conversations\Models\ChannelContact;
use Modules\Conversations\Models\ConversationMessage;
use Modules\CRM\Models\CrmLead;
use RuntimeException;

class CrmLinkService
{
    public function __construct(
        private readonly PhoneService $phones,
        private readonly Application $app,
        private readonly PackageServiceProviderLoader $providerLoader,
    ) {}

    public function isCrmEnabled(): bool
    {
        return ModuleStatus::enabled('crm')
            && $this->leadGateway(refreshProviders: true)->available();
    }

    public function convertToLead(ChannelContact $contact, ?int $userId = null, bool $checkDuplicate = true): array
    {
        $this->ensureEnabled();

        if ($contact->crm_lead_id) {
            throw new RuntimeException('This contact is already linked to a CRM lead.');
        }

        if ($checkDuplicate) {
            $existing = $this->findLeadByPhone($contact->phone);
            if ($existing) {
                $contact->update(['crm_lead_id' => $existing['id']]);

                return [...$existing, 'was_created' => false];
            }
        }

        $settings = $this->settings();
        $crm = (array) data_get($settings, 'crm', []);
        $assignedTo = ($crm['assign_to_conversation_staff'] ?? true) ? $userId : null;

        $lead = $this->leadGateway()->create([
            'name' => $contact->resolved_name,
            'customer_id' => $contact->crm_customer_id,
            'phone' => $contact->phone,
            'source' => ($crm['default_lead_source'] ?? '') ?: $contact->channel,
            'status' => $crm['default_lead_status'] ?? 'new',
            'assigned_to' => $assignedTo,
            'last_contacted_at' => $this->lastStaffReplyAt($contact),
            'created_by' => $userId,
            'updated_by' => $userId,
            'metadata' => array_filter([
                'origin' => $contact->channel,
                'channel_contact_id' => $contact->id,
                'default_pipeline_id' => $crm['default_pipeline_id'] ?? null,
                'default_stage_id' => $crm['default_stage_id'] ?? null,
            ], fn ($value) => $value !== null),
        ]);

        if (! isset($lead['id'])) {
            throw new RuntimeException('CRM lead could not be created.');
        }

        $contact->update(['crm_lead_id' => $lead['id']]);

        return [...$lead, 'was_created' => true];
    }

    public function syncExistingLinks(ChannelContact $contact): ChannelContact
    {
        $updates = [];

        if (! $contact->linked_user_id) {
            $portalUser = $this->findByPhone(User::class, ['phone'], $contact->phone, fn ($query) => $query->where('user_type', 'customer'));
            if ($portalUser) {
                $updates['linked_user_id'] = $portalUser->id;
            }
        }

        if (! $contact->crm_customer_id) {
            $customer = $this->findByPhone(Customer::class, ['phone', 'alternate_phone', 'whatsapp_number'], $contact->phone);
            if ($customer) {
                $updates['crm_customer_id'] = $customer->id;
            }
        }

        if ($updates !== []) {
            $contact->update($updates);
            $contact->refresh();
        }

        if ($this->isCrmEnabled() && ! $contact->crm_lead_id) {
            $lead = $this->findLeadByPhone($contact->phone);
            if ($lead) {
                $contact->update(['crm_lead_id' => $lead['id']]);
            }
        }

        return $contact->refresh();
    }

    public function syncMessageActivity(ChannelContact $contact, ConversationMessage $message, bool $isFirstMessage = false): void
    {
        if (! $this->isCrmEnabled() || ! $contact->crm_lead_id) {
            return;
        }

        $crm = (array) data_get($this->settings(), 'crm', []);
        if ($isFirstMessage && ! ($crm['save_first_message_as_note'] ?? true)) {
            return;
        }

        $direction = $message->direction === 'inbound' ? 'Customer message' : 'WhatsApp reply';

        $lead = CrmLead::query()->find($contact->crm_lead_id);
        if (! $lead) {
            return;
        }

        $direction = $message->direction === 'inbound' ? 'Customer message' : 'Staff reply';

        $content = trim((string) $message->body) ?: '['.ucfirst($message->type).' message]';

        $this->leadGateway()->addPrivateNote(
            (int) $contact->crm_lead_id,
            "{$direction}: {$content}",
            $message->sent_by,
            $this->isStaffReply($message) ? ($message->created_at ?? now()) : null,
        );
    }

    /**
     * A lead counts as contacted only once staff reply; customer messages and automatic replies do not.
     */
    private function isStaffReply(ConversationMessage $message): bool
    {
        return $message->direction === 'outbound' && $message->sent_by !== null;
    }

    private function lastStaffReplyAt(ChannelContact $contact): mixed
    {
        return ConversationMessage::query()
            ->whereIn('conversation_id', $contact->conversations()->select('id'))
            ->where('direction', 'outbound')
            ->whereNotNull('sent_by')
            ->max('created_at');
    }

    public function linkExistingLead(ChannelContact $contact, int $leadId): array
    {
        $this->ensureEnabled();

        $lead = $this->leadGateway()->find($leadId);

        if (! $lead) {
            throw new RuntimeException('CRM lead not found.');
        }

        $contact->update(['crm_lead_id' => $lead['id']]);

        return $lead;
    }

    public function unlink(ChannelContact $contact): void
    {
        $contact->update(['crm_lead_id' => null]);
    }

    public function searchLeads(string $term, int $limit = 10): array
    {
        $this->ensureEnabled();

        return $this->leadGateway()->search($term, $limit);
    }

    public function leadFor(ChannelContact $contact): ?array
    {
        if (! $contact->crm_lead_id || ! $this->isCrmEnabled()) {
            return null;
        }

        return $this->leadGateway()->find((int) $contact->crm_lead_id);
    }

    private function findLeadByPhone(?string $phone): ?array
    {
        $candidates = $this->phones->candidates($phone);
        if ($candidates === []) {
            return null;
        }

        $suffix = substr(preg_replace('/\D+/', '', (string) $phone), -4);

        foreach ($this->leadGateway()->findByPhoneCandidates($candidates, $suffix) as $lead) {
            if ($this->phones->matches($lead['phone'] ?? null, $phone)) {
                return $lead;
            }
        }

        return null;
    }

    private function findByPhone(string $model, array $columns, ?string $phone, ?callable $scope = null): mixed
    {
        $candidates = $this->phones->candidates($phone);
        if ($candidates === []) {
            return null;
        }

        $suffix = substr(preg_replace('/\D+/', '', (string) $phone), -4);
        $query = $model::query();
        if ($scope) {
            $scope($query);
        }

        $query->where(function ($query) use ($columns, $candidates, $suffix): void {
            foreach ($columns as $column) {
                $query->orWhereIn($column, $candidates);
                if ($suffix !== '') {
                    $query->orWhere($column, 'like', '%'.$suffix.'%');
                }
            }
        });

        return $query->limit(100)->get()->first(function ($record) use ($columns, $phone): bool {
            foreach ($columns as $column) {
                if ($this->phones->matches($record->{$column}, $phone)) {
                    return true;
                }
            }

            return false;
        });
    }

    private function settings(): array
    {
        return InstalledPackage::query()->where('slug', 'conversations')->value('settings') ?? [];
    }

    private function leadGateway(bool $refreshProviders = false): LeadGateway
    {
        $gateway = $this->app->make(LeadGateway::class);

        if ($refreshProviders && ! $gateway->available()) {
            $this->providerLoader->registerEnabledProviders();
            $gateway = $this->app->make(LeadGateway::class);
        }

        return $gateway;
    }

    private function ensureEnabled(): void
    {
        if (! $this->isCrmEnabled()) {
            throw new RuntimeException('The CRM module is not installed or enabled.');
        }
    }
}
