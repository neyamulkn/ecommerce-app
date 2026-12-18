<?php

namespace Modules\Conversations\Services;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ChannelContact;

class ContactService
{
    public function __construct(private readonly PhoneService $phones)
    {
    }

    public function findByExternalId(ChannelAccount $account, string $externalId): ?ChannelContact
    {
        return ChannelContact::query()
            ->where('account_id', $account->id)
            ->where('external_id', $externalId)
            ->first();
    }

    public function list(array $filters = []): LengthAwarePaginator
    {
        return ChannelContact::query()
            ->with(['account', 'linkedUser:id,name,email', 'crmCustomer:id,name,email,phone', 'latestConversation.assignee:id,name'])
            ->withCount('conversations')
            ->when($filters['account_id'] ?? null, fn ($q, $id) => $q->where('account_id', $id))
            ->forChannel($filters['channel'] ?? null)
            ->when(array_key_exists('is_blocked', $filters) && $filters['is_blocked'] !== null, fn ($q) => $q->where('is_blocked', (bool) $filters['is_blocked']))
            ->when(($filters['linked'] ?? null) === 'lead', fn ($q) => $q->whereNotNull('crm_lead_id'))
            ->when(($filters['linked'] ?? null) === 'customer', fn ($q) => $q->where(fn ($q) => $q->whereNotNull('linked_user_id')->orWhereNotNull('crm_customer_id')))
            ->when(($filters['linked'] ?? null) === 'unlinked', fn ($q) => $q->whereNull('crm_lead_id')->whereNull('linked_user_id')->whereNull('crm_customer_id'))
            ->search($filters['search'] ?? null)
            ->orderByDesc('last_message_at')
            ->paginate(min(100, max(5, (int) ($filters['per_page'] ?? 15))));
    }

    /**
     * @param  string|null  $phone  Only WhatsApp carries a phone number; Messenger
     *                              and Instagram identify contacts by an opaque id.
     */
    public function findOrCreateByExternalId(
        ChannelAccount $account,
        string $externalId,
        ?string $profileName = null,
        ?string $phone = null,
    ): ChannelContact {
        $contact = ChannelContact::query()->firstOrCreate(
            ['account_id' => $account->id, 'external_id' => $externalId],
            [
                'channel' => $account->channel,
                'phone' => $this->normalizePhone($phone),
                'name' => $profileName,
                'display_name' => $profileName,
            ]
        );

        return $this->refreshIdentity($contact, $profileName, $phone);
    }

    public function refreshIdentity(ChannelContact $contact, ?string $profileName = null, ?string $phone = null): ChannelContact
    {
        $updates = [];
        $normalizedPhone = $this->normalizePhone($phone);

        if ($normalizedPhone && $contact->phone !== $normalizedPhone) {
            $updates['phone'] = $normalizedPhone;
        }
        if ($profileName && $contact->name !== $profileName) {
            $updates['name'] = $profileName;
            $updates['display_name'] = $profileName;
        }

        if ($updates !== []) {
            $contact->update($updates);
        }

        return $contact->refresh();
    }

    private function normalizePhone(?string $phone): ?string
    {
        if (! $phone) {
            return null;
        }

        return $this->phones->normalize($phone) ?: $phone;
    }

    public function update(ChannelContact $contact, array $data): ChannelContact
    {
        $contact->update($data);

        return $contact->refresh();
    }

    public function block(ChannelContact $contact): ChannelContact
    {
        $contact->update(['is_blocked' => true]);

        return $contact;
    }

    public function unblock(ChannelContact $contact): ChannelContact
    {
        $contact->update(['is_blocked' => false]);

        return $contact;
    }
}
