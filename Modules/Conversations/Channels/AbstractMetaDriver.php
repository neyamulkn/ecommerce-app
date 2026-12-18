<?php

namespace Modules\Conversations\Channels;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Modules\Conversations\Channels\Data\ChannelProfileConfig;
use Modules\Conversations\Contracts\ChannelDriver;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ChannelContact;
use Throwable;

/**
 * Shared plumbing for the three Meta-hosted channels. They all sit behind the
 * same Graph host, sign webhooks the same way and report errors the same way;
 * only the endpoints and payload shapes differ per channel.
 */
abstract class AbstractMetaDriver implements ChannelDriver
{
    protected const GRAPH_HOST = 'https://graph.facebook.com';

    public function verifySignature(string $rawBody, ?string $signature, ChannelAccount $account): bool
    {
        if (! $account->app_secret || ! $signature) {
            return false;
        }

        return hash_equals('sha256=' . hash_hmac('sha256', $rawBody, $account->app_secret), $signature);
    }

    /**
     * Handover only exists on the Messenger Platform; elsewhere we always own
     * the thread, so there is nothing to report and nothing to claim.
     */
    public function parseThreadOwnership(array $entry, ChannelAccount $account): array
    {
        return [];
    }

    public function takeThreadControl(ChannelAccount $account, ChannelContact $contact): bool
    {
        return false;
    }

    public function supportsProfileSetup(): bool
    {
        return false;
    }

    public function pushProfileSetup(ChannelAccount $account, ChannelProfileConfig $config): array
    {
        return ['ok' => false, 'message' => $this->channel()->label() . ' has no configurable conversation entry points.'];
    }

    /**
     * Sender actions are best effort — a failure must never surface to the
     * agent or stop a message from being sent.
     */
    protected function attemptSenderAction(ChannelAccount $account, array $payload, string $description): void
    {
        try {
            $this->graph($account)->post($this->endpoint($account, "{$account->external_id}/messages"), $payload);
        } catch (Throwable $exception) {
            Log::debug('Conversations: ' . $description . ' failed', [
                'channel' => $this->channel()->value,
                'account_id' => $account->id,
                'message' => $exception->getMessage(),
            ]);
        }
    }

    protected function graph(ChannelAccount $account): PendingRequest
    {
        return Http::withToken($account->access_token);
    }

    protected function endpoint(ChannelAccount $account, string $path): string
    {
        return self::GRAPH_HOST . '/' . $account->api_version . '/' . ltrim($path, '/');
    }

    /**
     * Meta puts the human-readable reason under error.message; fall back to the
     * raw body so a non-JSON failure is not swallowed.
     */
    protected function errorMessage(mixed $response, string $fallback = 'Request failed.'): string
    {
        return (string) (data_get($response->json(), 'error.message') ?: ($response->body() ?: $fallback));
    }

    /**
     * Find the account behind a webhook entry by its channel-scoped id.
     */
    protected function accountByExternalId(?string $externalId): ?ChannelAccount
    {
        if (! $externalId) {
            return null;
        }

        return ChannelAccount::query()
            ->where('channel', $this->channel()->value)
            ->where('external_id', $externalId)
            ->first();
    }
}
