<?php

namespace Modules\Conversations\Services;

use App\Services\RealtimeSettingsService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Conversations\Enums\Channel;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ConversationMessage;

/**
 * Answers "why is nothing arriving in the Inbox?" without making anyone read
 * a log file.
 *
 * Every check reports what is wrong *and* the one action that fixes it, since
 * the failures here are nearly always setup rather than code.
 */
class ReadinessService
{
    /**
     * A queued webhook older than this means nothing is draining the queue.
     */
    private const STALE_JOB_SECONDS = 60;

    public function report(): array
    {
        $environment = [
            $this->publicUrlCheck(),
            $this->queueWorkerCheck(),
            $this->broadcastingCheck(),
        ];

        return [
            'environment' => $environment,
            'channels' => $this->channelChecks(),
            'accounts' => $this->accountChecks(),
            'checked_at' => now()->toIso8601String(),
            'blocking_issues' => count(array_filter($environment, fn (array $c): bool => $c['status'] === 'fail')),
        ];
    }

    /**
     * Meta has to reach this host from the public internet, and it also has to
     * fetch outbound Messenger/Instagram attachments from it.
     */
    private function publicUrlCheck(): array
    {
        $url = (string) config('app.url');
        $host = (string) (parse_url($url, PHP_URL_HOST) ?: '');
        $scheme = parse_url($url, PHP_URL_SCHEME);

        $isLocal = $host === ''
            || in_array($host, ['localhost', '127.0.0.1', '::1'], true)
            || str_ends_with($host, '.test')
            || str_ends_with($host, '.local')
            || str_ends_with($host, '.localhost')
            || (bool) filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4)
                && ! filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE);

        if ($isLocal) {
            return $this->check('public_url', 'Public URL', 'fail', $url ?: 'not set',
                'Meta cannot reach this address, so no webhook will ever arrive and Messenger/Instagram attachments cannot be fetched.',
                'Start a tunnel (ngrok, cloudflared) and set APP_URL to the public https address, then run: php artisan optimize:clear');
        }

        if ($scheme !== 'https') {
            return $this->check('public_url', 'Public URL', 'warn', $url,
                'Meta requires https for webhook callbacks.',
                'Set APP_URL to the https address of your tunnel or domain.');
        }

        return $this->check('public_url', 'Public URL', 'pass', $url,
            'Reachable addresses cannot be proven from inside the app — the "last received" column below is the real proof.');
    }

    /**
     * Webhooks are handled in a queued job, so without a worker every message
     * is accepted and then silently never processed.
     */
    private function queueWorkerCheck(): array
    {
        $connection = (string) config('queue.default');

        if ($connection === 'sync') {
            return $this->check('queue', 'Queue worker', 'warn', 'sync driver',
                'Webhooks are processed inside the request, which makes Meta wait and risks timeouts.',
                'Choose Database Queue under Admin > Queue Setup, then start the displayed worker command.');
        }

        if ($connection !== 'database' || ! Schema::hasTable('jobs')) {
            return $this->check('queue', 'Queue worker', 'warn', $connection,
                'Queue depth cannot be inspected for this driver.',
                'Make sure a worker is running for the ' . $connection . ' connection.');
        }

        $pending = DB::table('jobs')->count();
        $oldest = DB::table('jobs')->min('available_at');
        $failed = Schema::hasTable('failed_jobs') ? DB::table('failed_jobs')->count() : 0;
        $stalledFor = $oldest ? (int) now()->diffInSeconds(Carbon::createFromTimestamp($oldest), true) : 0;

        $detail = $pending . ' pending, ' . $failed . ' failed';

        if ($pending > 0 && $stalledFor > self::STALE_JOB_SECONDS) {
            return $this->check('queue', 'Queue worker', 'fail', $detail,
                'The oldest queued job has been waiting ' . $this->humanSeconds($stalledFor) . ', so nothing is draining the queue.',
                'Run: php artisan queue:work');
        }

        if ($failed > 0) {
            return $this->check('queue', 'Queue worker', 'warn', $detail,
                'Some jobs failed — a failed webhook job means those messages never reached the Inbox.',
                'Inspect with: php artisan queue:failed');
        }

        return $this->check('queue', 'Queue worker', 'pass', $detail,
            'Queued webhooks are being processed.');
    }

    private function broadcastingCheck(): array
    {
        $driver = (string) config('broadcasting.default');
        $enabled = (bool) data_get(app(RealtimeSettingsService::class)->all(), 'enabled', false);

        if (in_array($driver, ['log', 'null'], true) || ! $enabled) {
            return $this->check('broadcasting', 'Realtime updates', 'warn',
                $driver . ($enabled ? '' : ', disabled in settings'),
                'Messages are still stored, but agents must refresh the Inbox to see them.',
                'Enable realtime under Settings → Notifications and run: php artisan reverb:start');
        }

        return $this->check('broadcasting', 'Realtime updates', 'pass', $driver,
            'The Inbox updates without a refresh.');
    }

    /**
     * One row per channel, so a channel nobody configured is visible as such
     * rather than looking like a channel with no traffic.
     */
    private function channelChecks(): array
    {
        $accounts = ChannelAccount::query()
            ->selectRaw("channel, count(*) as total, sum(case when is_active = 1 and is_verified = 1 and health_status = 'healthy' then 1 else 0 end) as active")
            ->groupBy('channel')
            ->get()
            ->keyBy('channel');

        $lastInbound = ConversationMessage::query()
            ->where('direction', 'inbound')
            ->selectRaw('channel, max(created_at) as last_at')
            ->groupBy('channel')
            ->pluck('last_at', 'channel');

        return array_map(function (Channel $channel) use ($accounts, $lastInbound): array {
            $key = $channel->value;
            $total = (int) ($accounts[$key]->total ?? 0);

            return [
                'channel' => $key,
                'label' => $channel->label(),
                'accounts' => $total,
                'active_accounts' => (int) ($accounts[$key]->active ?? 0),
                'callback_url' => url('/api/v1/conversations/webhook/' . $key),
                'webhook_fields' => $channel->webhookFields(),
                'last_received_at' => ($at = $lastInbound[$key] ?? null) ? Carbon::parse($at)->toIso8601String() : null,
                'status' => match (true) {
                    $total === 0 => 'idle',
                    ! isset($lastInbound[$key]) => 'warn',
                    default => 'pass',
                },
                'hint' => match (true) {
                    $total === 0 => 'No account connected for this channel yet.',
                    ! isset($lastInbound[$key]) => 'Connected, but no customer message has ever arrived — check the callback URL and subscribed fields in the Meta App Dashboard.',
                    default => 'Receiving messages.',
                },
            ];
        }, Channel::cases());
    }

    private function accountChecks(): array
    {
        return ChannelAccount::query()
            ->withMax(['messages as last_received_at' => fn ($query) => $query->where('direction', 'inbound')], 'created_at')
            ->orderBy('channel')
            ->orderBy('label')
            ->get()
            ->map(fn (ChannelAccount $account): array => [
                'id' => $account->id,
                'label' => $account->label,
                'channel' => $account->channel,
                'channel_label' => $account->channelLabel(),
                'token_status' => $account->status,
                'token_ok' => $account->status === 'active',
                'has_app_secret' => filled($account->app_secret),
                'webhook_status' => $account->webhook_status ?: 'unverified',
                'webhook_ok' => $account->webhook_status === 'verified',
                'webhook_error' => $account->webhook_last_error,
                'last_verified_at' => $account->last_verified_at?->toIso8601String(),
                'last_received_at' => $account->last_received_at ? Carbon::parse($account->last_received_at)->toIso8601String() : null,
                'hint' => $this->accountHint($account),
            ])
            ->all();
    }

    /**
     * How long a verified token is trusted before the panel starts asking for
     * a fresh check. Temporary Meta tokens die after about a day, and nothing
     * announces it — the channel simply goes quiet.
     */
    private const STALE_VERIFICATION_DAYS = 3;

    private function accountHint(ChannelAccount $account): ?string
    {
        if (blank($account->app_secret)) {
            return 'No app secret stored, so inbound webhooks cannot be verified and are all rejected.';
        }

        if ($account->status === 'invalid_token') {
            return $account->last_error ?: 'The access token was rejected. Run "Test" for the reason.';
        }

        if ($account->status !== 'active') {
            return 'Run "Test" on this account — the access token has not been verified.';
        }

        if ($stale = $this->staleVerificationHint($account)) {
            return $stale;
        }

        if ($account->webhook_status !== 'verified') {
            return $account->webhook_last_error ?: 'Run "Verify webhook" once the callback URL is saved in the Meta App Dashboard.';
        }

        return null;
    }

    /**
     * An account can read "active" long after its token died, because that
     * status is only written when someone presses Test. Silence on a channel
     * that used to receive traffic is the symptom worth naming.
     */
    private function staleVerificationHint(ChannelAccount $account): ?string
    {
        $verifiedAt = $account->last_verified_at;

        if ($verifiedAt === null) {
            return 'Shown as active but never verified — run "Test" to confirm the token works.';
        }

        if ($verifiedAt->gt(now()->subDays(self::STALE_VERIFICATION_DAYS))) {
            return null;
        }

        $lastReceived = $account->last_received_at ? Carbon::parse($account->last_received_at) : null;

        return $lastReceived && $lastReceived->lt($verifiedAt)
            ? 'Last verified ' . $verifiedAt->diffForHumans() . ' and nothing has arrived since — run "Test" in case the token expired.'
            : 'Last verified ' . $verifiedAt->diffForHumans() . ' — run "Test" to confirm the token has not expired.';
    }

    private function check(string $key, string $label, string $status, string $detail, string $why, ?string $fix = null): array
    {
        return compact('key', 'label', 'status', 'detail', 'why', 'fix');
    }

    private function humanSeconds(int $seconds): string
    {
        return $seconds < 120 ? $seconds . 's' : intdiv($seconds, 60) . 'm';
    }
}
