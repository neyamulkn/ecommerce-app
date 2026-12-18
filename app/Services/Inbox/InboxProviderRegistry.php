<?php

namespace App\Services\Inbox;

use App\Contracts\Inbox\InboxMutableMessageProvider;
use App\Contracts\Inbox\InboxProvider;
use App\Models\User;
use Illuminate\Support\Collection;
use InvalidArgumentException;

class InboxProviderRegistry
{
    /** @var Collection<string, InboxProvider> */
    private Collection $providers;

    /** @param iterable<InboxProvider> $providers */
    public function __construct(iterable $providers)
    {
        $this->providers = collect($providers)
            ->filter(fn (mixed $provider): bool => $provider instanceof InboxProvider)
            ->keyBy(fn (InboxProvider $provider): string => $provider->key());
    }

    public function get(string $key): InboxProvider
    {
        $provider = $this->providers->get($key);

        if (! $provider || ! $provider->available()) {
            throw new InvalidArgumentException("Inbox provider [{$key}] is unavailable.");
        }

        return $provider;
    }

    /** @return Collection<string, InboxProvider> */
    public function availableFor(User $user): Collection
    {
        return $this->providers
            ->filter(fn (InboxProvider $provider): bool => $provider->available())
            ->filter(fn (InboxProvider $provider): bool => $user->isSuperAdmin() || $user->hasPermission($provider->permission()));
    }

    public function descriptors(User $user): array
    {
        return $this->availableFor($user)
            ->map(fn (InboxProvider $provider): array => [
                'key' => $provider->key(),
                'label' => $provider->label(),
                'permission' => $provider->permission(),
                'capabilities' => [
                    'attachments' => $provider->supportsAttachments(),
                    'internal_notes' => $provider->supportsVisibility('internal'),
                    'message_mutation' => $provider instanceof InboxMutableMessageProvider,
                ],
            ])
            ->values()
            ->all();
    }
}
