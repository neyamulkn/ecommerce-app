<?php

namespace App\Services\Inbox;

use App\Contracts\Inbox\WorkspaceContext;
use App\Models\InboxContact;
use App\Models\InboxContactIdentity;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

class InboxContactService
{
    public function __construct(private readonly WorkspaceContext $workspace) {}

    public function resolve(array $contactData, array $sourceData = []): ?InboxContact
    {
        $contactData = array_filter($contactData, fn (mixed $value): bool => filled($value));
        $identities = $this->identities($contactData, $sourceData);

        if ($contactData === [] && $identities === []) {
            return null;
        }

        return DB::transaction(function () use ($contactData, $identities): InboxContact {
            $contact = $this->findByIdentities($identities)
                ?? InboxContact::query()->create([
                    ...$contactData,
                    'workspace_key' => $this->workspace->key(),
                ]);

            if ($contactData !== []) {
                $contact->fill($contactData)->save();
            }

            foreach ($identities as $identity) {
                InboxContactIdentity::query()->updateOrCreate(
                    [
                        'workspace_key' => $this->workspace->key(),
                        'provider_key' => $identity['provider_key'],
                        'identity_type' => $identity['identity_type'],
                        'identity_value' => $identity['identity_value'],
                    ],
                    ['inbox_contact_id' => $contact->id],
                );
            }

            return $contact->refresh();
        });
    }

    private function findByIdentities(array $identities): ?InboxContact
    {
        if ($identities === []) {
            return null;
        }

        $identity = InboxContactIdentity::query()
            ->where('workspace_key', $this->workspace->key())
            ->where(function (Builder $query) use ($identities): void {
                foreach ($identities as $candidate) {
                    $query->orWhere(function (Builder $match) use ($candidate): void {
                        $match->where('provider_key', $candidate['provider_key'])
                            ->where('identity_type', $candidate['identity_type'])
                            ->where('identity_value', $candidate['identity_value']);
                    });
                }
            })
            ->with('contact')
            ->first();

        return $identity?->contact;
    }

    private function identities(array $contactData, array $sourceData): array
    {
        $identities = [];

        if (filled($contactData['email'] ?? null)) {
            $identities[] = [
                'provider_key' => 'core',
                'identity_type' => 'email',
                'identity_value' => mb_strtolower(trim((string) $contactData['email'])),
            ];
        }

        if (filled($contactData['phone'] ?? null)) {
            $phone = preg_replace('/[^0-9+]/', '', (string) $contactData['phone']);
            if ($phone !== '') {
                $identities[] = [
                    'provider_key' => 'core',
                    'identity_type' => 'phone',
                    'identity_value' => $phone,
                ];
            }
        }

        if (filled($sourceData['external_id'] ?? null)) {
            $identities[] = [
                'provider_key' => (string) ($sourceData['provider_key'] ?? 'core'),
                'identity_type' => 'external',
                'identity_value' => trim((string) $sourceData['external_id']),
            ];
        }

        return collect($identities)
            ->unique(fn (array $identity): string => implode('|', $identity))
            ->values()
            ->all();
    }
}
