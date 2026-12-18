<?php

namespace Modules\Conversations\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Services\Queue\QueueDispatchService;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Log;
use Modules\Conversations\Channels\ChannelManager;
use Modules\Conversations\Enums\Channel;
use Modules\Conversations\Jobs\ProcessWebhookEventJob;
use Modules\Conversations\Services\WebhookService;

class WebhookController extends Controller
{
    public function __construct(
        private readonly WebhookService $webhook,
        private readonly ChannelManager $channels,
    ) {}

    public function verify(Request $request, string $channel = Channel::WhatsApp->value): Response
    {
        if (! $this->channels->supports($channel)) {
            return response('Not Found', 404);
        }

        $challenge = $this->webhook->verifyChallenge([
            'hub_mode' => $request->query('hub_mode', $request->query('hub.mode')),
            'hub_verify_token' => $request->query('hub_verify_token', $request->query('hub.verify_token')),
            'hub_challenge' => $request->query('hub_challenge', $request->query('hub.challenge')),
        ]);

        if ($challenge === null) {
            return response('Forbidden', 403);
        }

        return response($challenge, 200);
    }

    public function receive(Request $request, string $channel = Channel::WhatsApp->value): Response
    {
        if (! $this->channels->supports($channel)) {
            return response('Not Found', 404);
        }

        $rawBody = $request->getContent();
        $payload = json_decode($rawBody, true) ?? [];

        // Each Meta product posts to its own callback URL and stamps the
        // payload with its own `object`. A mismatch means the URL was
        // configured against the wrong product, and parsing it with this
        // channel's driver would silently produce nonsense.
        if (! $this->matchesChannel($payload, $channel)) {
            return $this->discard($channel, 'payload is for the "'.($payload['object'] ?? 'unknown').'" product, not '.$channel, $payload);
        }

        $account = $this->webhook->resolveAccount($payload, $channel);

        // Meta retries anything that is not a 200, so an unknown account is
        // acknowledged rather than rejected.
        if (! $account) {
            return $this->discard($channel, 'no '.$channel.' account matches this payload', $payload);
        }

        if (! $this->webhook->verifySignature($rawBody, $request->header('X-Hub-Signature-256'), $account)) {
            Log::warning('Conversations: webhook signature rejected', [
                'channel' => $channel,
                'account_id' => $account->id,
                'signed' => $request->hasHeader('X-Hub-Signature-256'),
                'reason' => $request->hasHeader('X-Hub-Signature-256')
                    ? 'signature does not match the app secret stored on this account'
                    : 'request carried no X-Hub-Signature-256 header',
            ]);

            return response('Forbidden', 403);
        }

        Log::info('Conversations: webhook accepted', [
            'channel' => $channel,
            'account_id' => $account->id,
            'entries' => count((array) ($payload['entry'] ?? [])),
        ]);

        foreach ((array) ($payload['entry'] ?? []) as $entry) {
            $entryAccount = $this->webhook->resolveAccount(['entry' => [$entry]], $channel);

            if ($entryAccount) {
                QueueDispatchService::dispatch(
                    feature: 'conversation_webhooks',
                    job: new ProcessWebhookEventJob($entry, $entryAccount->id),
                    afterResponse: true,
                );
            }
        }

        return response('EVENT_RECEIVED', 200);
    }

    /**
     * Meta retries anything that is not a 200, so a payload we cannot use is
     * still acknowledged — but silently dropping it leaves no way to tell
     * "Meta never called" apart from "Meta called and we ignored it".
     */
    private function discard(string $channel, string $reason, array $payload): Response
    {
        Log::warning('Conversations: webhook discarded', [
            'channel' => $channel,
            'reason' => $reason,
            'object' => $payload['object'] ?? null,
            'entry_ids' => array_values(array_filter(array_map(
                fn (array $entry): mixed => $entry['id'] ?? null,
                (array) ($payload['entry'] ?? [])
            ))),
        ]);

        return response('EVENT_RECEIVED', 200);
    }

    private function matchesChannel(array $payload, string $channel): bool
    {
        $object = $payload['object'] ?? null;

        // Older WhatsApp payloads and hand-made test posts omit `object`.
        return $object === null || $object === Channel::from($channel)->webhookObject();
    }
}
