<?php

namespace App\Services;

use App\Contracts\Inbox\WorkspaceContext;
use App\Models\CommunicationAccount;
use App\Services\Communication\CommunicationProviderRegistry;
use App\Support\TimezoneDateTime;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection as SupportCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use RuntimeException;
use Throwable;

class CommunicationAccountService
{
    /** Non-field settings an email or SMS account may keep (the SMTP preset the admin picked, a timeout). */
    private const EXTRA_SETTINGS = ['preset', 'timeout'];

    public function __construct(
        private readonly WorkspaceContext $workspace,
        private readonly CommunicationProviderRegistry $providers,
    ) {}

    public function list(?string $channel = null): Collection
    {
        return $this->accounts()
            ->when($channel, fn ($query, string $value) => $query->where('channel', $value))
            ->orderBy('channel')
            ->orderByDesc('is_default_transactional')
            ->orderByDesc('is_default_marketing')
            ->orderBy('priority')
            ->orderBy('label')
            ->get();
    }

    public function save(array $data, ?CommunicationAccount $account, int $userId): CommunicationAccount
    {
        return DB::transaction(function () use ($data, $account, $userId): CommunicationAccount {
            $account ??= new CommunicationAccount([
                'workspace_key' => $this->workspace->key(),
                'created_by' => $userId,
            ]);
            abort_unless($account->workspace_key === $this->workspace->key(), 404);
            $isNew = ! $account->exists;
            $credentials = collect($data['credentials'] ?? [])->filter(fn (mixed $value): bool => filled($value))->all();
            unset($data['credentials']);

            if ($account->exists && $account->channel !== $data['channel']) {
                throw new RuntimeException('An account channel cannot be changed after creation.');
            }

            if ($this->providers->supports($data['channel'])) {
                [$data['settings'], $credentials] = $this->splitProviderValues($data['channel'], $data['provider'], (array) ($data['settings'] ?? []), $credentials);
            }

            $account->fill($data);
            if ($account->channel === 'whatsapp') {
                $account->external_id = data_get($account->settings, 'phone_number_id');
            }

            $connectionChanged = $isNew || $credentials !== [] || $account->isDirty(['provider', 'settings']);
            // Secrets of a provider the account no longer uses must not linger.
            $storedCredentials = $account->isDirty('provider') ? [] : ($account->encrypted_credentials ?? []);
            $account->encrypted_credentials = array_replace($storedCredentials, $credentials);
            $account->updated_by = $userId;
            $account->is_verified = $connectionChanged ? false : $account->is_verified;
            $account->health_status = $connectionChanged ? 'untested' : $account->health_status;
            $account->last_error = $connectionChanged ? null : $account->last_error;
            $account->save();

            if ($account->is_active) {
                $this->assignMissingDefaults($account);
            } else {
                $this->replaceDefaultsFor($account);
            }

            return $account->refresh();
        });
    }

    public function makeDefault(CommunicationAccount $account, string $usage): CommunicationAccount
    {
        $this->assertWorkspace($account);
        abort_unless($account->is_active, 422, 'Only an active account can be made default.');
        $column = $usage === 'marketing' ? 'is_default_marketing' : 'is_default_transactional';

        DB::transaction(function () use ($account, $column): void {
            $this->accounts()->where('channel', $account->channel)->where('id', '!=', $account->id)->update([$column => false]);
            $account->update([$column => true]);
        });

        return $account->refresh();
    }

    public function delete(CommunicationAccount $account): void
    {
        $this->assertWorkspace($account);
        DB::transaction(function () use ($account): void {
            $transactional = $account->is_default_transactional;
            $marketing = $account->is_default_marketing;
            $channel = $account->channel;
            $account->delete();

            if ($transactional) {
                $this->promote($channel, 'transactional');
            }
            if ($marketing) {
                $this->promote($channel, 'marketing');
            }
        });
    }

    public function resolve(string $channel, string $usage = 'transactional', ?int $preferredId = null): ?CommunicationAccount
    {
        $query = $this->accounts()
            ->where('channel', $channel)
            ->where('is_active', true)
            ->where('health_status', '!=', 'failed');

        if ($preferredId) {
            $preferred = (clone $query)->whereKey($preferredId)->first();
            if ($preferred && ($usage !== 'marketing' || $this->isWithinMarketingLimits($preferred))) {
                return $preferred;
            }
        }

        $defaultColumn = $usage === 'marketing' ? 'is_default_marketing' : 'is_default_transactional';

        if ($usage !== 'marketing') {
            return $query->orderByDesc($defaultColumn)->orderBy('priority')->first();
        }

        return $query
            ->withCount([
                'deliveries as deliveries_today_count' => fn ($deliveries) => $deliveries->where('created_at', '>=', TimezoneDateTime::startOfDay()),
                'deliveries as deliveries_hour_count' => fn ($deliveries) => $deliveries->where('created_at', '>=', now()->startOfHour()),
            ])
            ->get()
            ->filter(fn (CommunicationAccount $candidate): bool => ($candidate->daily_limit === null || $candidate->deliveries_today_count < $candidate->daily_limit)
                && ($candidate->hourly_limit === null || $candidate->deliveries_hour_count < $candidate->hourly_limit))
            ->sortBy(fn (CommunicationAccount $candidate): array => [
                $candidate->{$defaultColumn} ? 0 : 1,
                $candidate->is_default_transactional ? 0 : 1,
                $candidate->priority,
            ])
            ->first();
    }

    /**
     * The account to send with first, then the other healthy accounts of the channel to fall
     * back on if it fails, in default and priority order. A locked sender has no fallback.
     *
     * @return SupportCollection<int, CommunicationAccount>
     */
    public function failoverCandidates(string $channel, string $usage = 'transactional', ?int $preferredId = null, bool $locked = false): SupportCollection
    {
        $primary = $locked && $preferredId
            ? $this->resolveCampaignSender($channel, $preferredId)
            : $this->resolve($channel, $usage, $preferredId);

        if (! $primary || $locked) {
            return collect(array_filter([$primary]));
        }

        $defaultColumn = $usage === 'marketing' ? 'is_default_marketing' : 'is_default_transactional';
        $fallbacks = $this->accounts()
            ->where('channel', $channel)
            ->where('is_active', true)
            ->where('health_status', '!=', 'failed')
            ->whereKeyNot($primary->getKey())
            ->orderByDesc($defaultColumn)
            ->orderBy('priority')
            ->orderBy('id')
            ->get()
            ->when($usage === 'marketing', fn (Collection $accounts) => $accounts->filter(fn (CommunicationAccount $account): bool => $this->isWithinMarketingLimits($account)));

        return collect([$primary])->concat($fallbacks->values());
    }

    public function resolveCampaignSender(string $channel, ?int $preferredId = null): ?CommunicationAccount
    {
        $query = $this->accounts()
            ->where('channel', $channel)
            ->where('is_active', true)
            ->where('health_status', '!=', 'failed');

        if ($preferredId) {
            return (clone $query)->whereKey($preferredId)->first();
        }

        $candidates = $query
            ->withCount([
                'deliveries as deliveries_today_count' => fn ($deliveries) => $deliveries->where('created_at', '>=', TimezoneDateTime::startOfDay()),
                'deliveries as deliveries_hour_count' => fn ($deliveries) => $deliveries->where('created_at', '>=', now()->startOfHour()),
            ])
            ->orderByDesc('is_default_marketing')
            ->orderByDesc('is_default_transactional')
            ->orderBy('priority')
            ->orderBy('label')
            ->get();

        return $candidates->first(fn (CommunicationAccount $account): bool => $this->isWithinMarketingLimits($account))
            ?? $candidates->first();
    }

    public function remainingMarketingCapacity(
        CommunicationAccount $account,
        int $reservedToday = 0,
        int $reservedThisHour = 0,
    ): ?int {
        $limits = [];
        $localNow = now(business_timezone());

        if ($account->daily_limit !== null) {
            $usedToday = $account->deliveries()
                ->where('created_at', '>=', $localNow->copy()->startOfDay()->utc())
                ->count();
            $limits[] = max(0, $account->daily_limit - $usedToday - $reservedToday);
        }

        if ($account->hourly_limit !== null) {
            $usedThisHour = $account->deliveries()
                ->where('created_at', '>=', now()->startOfHour())
                ->count();
            $limits[] = max(0, $account->hourly_limit - $usedThisHour - $reservedThisHour);
        }

        return $limits === [] ? null : min($limits);
    }

    public function nextMarketingAvailableAt(CommunicationAccount $account): Carbon
    {
        $localNow = now(business_timezone());
        $candidates = [now()];

        if ($account->daily_limit !== null
            && $account->deliveries()->where('created_at', '>=', $localNow->copy()->startOfDay()->utc())->count() >= $account->daily_limit) {
            $candidates[] = $localNow->copy()->addDay()->startOfDay()->utc();
        }

        if ($account->hourly_limit !== null
            && $account->deliveries()->where('created_at', '>=', now()->startOfHour())->count() >= $account->hourly_limit) {
            $candidates[] = now()->startOfHour()->addHour();
        }

        return collect($candidates)->sortByDesc(fn (Carbon $date): int => $date->getTimestamp())->first();
    }

    public function hasReady(string $channel, string $usage = 'transactional'): bool
    {
        $hasAccount = $this->accounts()
            ->where('channel', $channel)
            ->where('is_active', true)
            ->where('health_status', '!=', 'failed')
            ->exists();

        return $hasAccount || ($channel === 'email' && $this->hasDefaultMailConfig());
    }

    public function hasDefaultMailConfig(): bool
    {
        $mailer = (string) config('mail.default');
        $configuration = config("mail.mailers.{$mailer}");
        $transport = is_array($configuration) ? (string) ($configuration['transport'] ?? '') : '';

        return $mailer !== ''
            && is_array($configuration)
            && ! in_array($transport, ['array', 'log'], true)
            && filled(config('mail.from.address'));
    }

    public function testConnection(CommunicationAccount $account): CommunicationAccount
    {
        $this->assertWorkspace($account);
        try {
            $details = $this->runtimeConfig($account);
            match ($account->channel) {
                'email', 'sms' => $this->providers->find($account->channel, $account->provider)->verify($details),
                'whatsapp' => $this->testWhatsApp($account, $details),
                default => throw new RuntimeException('Unsupported communication channel.'),
            };

            $account->update(['is_verified' => true, 'health_status' => 'healthy', 'last_tested_at' => now(), 'last_error' => null]);
        } catch (Throwable $exception) {
            $account->update(['is_verified' => false, 'health_status' => 'failed', 'last_tested_at' => now(), 'last_error' => mb_substr($exception->getMessage(), 0, 2000)]);
            throw $exception;
        }

        return $account->refresh();
    }

    public function runtimeConfig(CommunicationAccount $account): array
    {
        $this->assertWorkspace($account);
        $credentials = $account->encrypted_credentials ?? [];

        $defaults = match (true) {
            $account->channel === 'whatsapp' && $account->provider === 'meta_cloud' => [
                'api_version' => config('services.meta.graph_api_version', 'v23.0'),
            ],
            default => $this->providers->defaults($account->channel, $account->provider),
        };

        return array_replace($defaults, $account->settings ?? [], $credentials, [
            'provider' => $account->provider,
            'channel' => $account->channel,
        ]);
    }

    public function configureEmailMailer(CommunicationAccount $account): string
    {
        $config = $this->runtimeConfig($account);
        $mailer = 'communication_account_'.$account->id;
        config(["mail.mailers.{$mailer}" => $this->providers->email($account->provider)->mailerConfig($config)]);
        app('mail.manager')->purge($mailer);

        return $mailer;
    }

    /** Sets the account's sender identity on an outgoing message. */
    public function applySender(mixed $message, CommunicationAccount $account): void
    {
        $settings = $account->settings ?? [];

        if (filled($settings['from_address'] ?? null)) {
            $message->from($settings['from_address'], ($settings['from_name'] ?? null) ?: config('app.name'));
        }

        if (filled($settings['reply_to'] ?? null)) {
            $message->replyTo($settings['reply_to']);
        }
    }

    public function sendTestSms(CommunicationAccount $account, string $phone): void
    {
        $this->assertWorkspace($account);
        abort_unless($account->channel === 'sms' && $account->is_active, 422, 'Select an active SMS account.');

        try {
            $this->providers->sms($account->provider)->send(
                $this->runtimeConfig($account),
                $phone,
                'Test SMS from '.config('app.name').': your SMS sender is working.',
            );
            $account->update(['is_verified' => true, 'health_status' => 'healthy', 'last_tested_at' => now(), 'last_error' => null]);
        } catch (Throwable $exception) {
            $account->update(['is_verified' => false, 'health_status' => 'failed', 'last_tested_at' => now(), 'last_error' => mb_substr($exception->getMessage(), 0, 2000)]);
            throw $exception;
        }
    }

    public function sendTestEmail(CommunicationAccount $account, string $recipient): void
    {
        $this->assertWorkspace($account);
        abort_unless($account->channel === 'email' && $account->is_active, 422, 'Select an active email account.');
        $mail = Mail::mailer($this->configureEmailMailer($account));

        try {
            $mail->html(
                '<h2>Test email</h2><p>This is a test email from '.e($account->label).'.</p><p>Your email sender successfully submitted this message.</p>',
                function ($message) use ($recipient, $account): void {
                    $message->to($recipient)->subject('Test email - '.config('app.name'));
                    $this->applySender($message, $account);
                },
            );
            $account->update(['is_verified' => true, 'health_status' => 'healthy', 'last_tested_at' => now(), 'last_error' => null]);
        } catch (Throwable $exception) {
            $account->update(['is_verified' => false, 'health_status' => 'failed', 'last_tested_at' => now(), 'last_error' => 'Test email failed: '.mb_substr($exception->getMessage(), 0, 1500)]);
            throw $exception;
        }
    }

    public function sendDefaultTestEmail(string $recipient): void
    {
        throw_unless(
            $this->hasDefaultMailConfig(),
            new RuntimeException('The server email fallback is not configured.'),
        );

        Mail::mailer((string) config('mail.default'))->html(
            '<h2>Test email</h2><p>This email was sent using the server-managed mail connection from the project environment.</p><p>Your email fallback successfully submitted this message.</p>',
            function ($message) use ($recipient): void {
                $message->to($recipient)->subject('Fallback test email - '.config('app.name'));
            },
        );
    }

    /**
     * Keeps only the values the provider's fields declare: secret fields go to the encrypted
     * credentials, everything else to the plain settings. A secret sent in settings by mistake
     * is moved, never stored in plain text.
     *
     * @return array{0: array, 1: array}
     */
    private function splitProviderValues(string $channel, string $provider, array $settings, array $credentials): array
    {
        $fields = collect($this->providers->fields($channel, $provider));
        $secretKeys = $fields->where('secret', true)->pluck('key')->all();
        $settingKeys = [...$fields->where('secret', false)->pluck('key')->all(), ...self::EXTRA_SETTINGS];

        $secrets = collect([...array_intersect_key($settings, array_flip($secretKeys)), ...$credentials])
            ->only($secretKeys)
            ->filter(fn (mixed $value): bool => filled($value))
            ->all();

        return [collect($settings)->only($settingKeys)->all(), $secrets];
    }

    private function testWhatsApp(CommunicationAccount $account, array $details): void
    {
        throw_unless($account->provider === 'meta_cloud', new RuntimeException('Unsupported WhatsApp provider.'));
        foreach (['phone_number_id', 'access_token'] as $key) {
            throw_unless(filled($details[$key] ?? null), new RuntimeException("WhatsApp {$key} is required."));
        }
        $response = Http::withToken($details['access_token'])
            ->get('https://graph.facebook.com/'.$details['api_version']."/{$details['phone_number_id']}", ['fields' => 'display_phone_number,verified_name']);
        throw_if($response->failed(), new RuntimeException('WhatsApp connection failed: '.$response->body()));
    }

    private function assignMissingDefaults(CommunicationAccount $account): void
    {
        foreach (['transactional', 'marketing'] as $usage) {
            $column = $usage === 'marketing' ? 'is_default_marketing' : 'is_default_transactional';
            if ($this->accounts()->where('channel', $account->channel)->where($column, true)->doesntExist()) {
                $account->update([$column => true]);
            }
        }
    }

    private function replaceDefaultsFor(CommunicationAccount $account): void
    {
        if ($account->is_default_transactional) {
            $account->update(['is_default_transactional' => false]);
            $this->promote($account->channel, 'transactional');
        }
        if ($account->is_default_marketing) {
            $account->update(['is_default_marketing' => false]);
            $this->promote($account->channel, 'marketing');
        }
    }

    private function promote(string $channel, string $usage): void
    {
        $column = $usage === 'marketing' ? 'is_default_marketing' : 'is_default_transactional';
        $candidate = $this->accounts()->where('channel', $channel)->where('is_active', true)->orderBy('priority')->first();
        $candidate?->update([$column => true]);
    }

    private function isWithinMarketingLimits(CommunicationAccount $account): bool
    {
        if ($account->daily_limit !== null
            && ($account->getAttributes()['deliveries_today_count']
                ?? $account->deliveries()->where('created_at', '>=', TimezoneDateTime::startOfDay())->count())
                >= $account->daily_limit) {
            return false;
        }

        return $account->hourly_limit === null
            || ($account->getAttributes()['deliveries_hour_count']
                ?? $account->deliveries()->where('created_at', '>=', now()->startOfHour())->count())
                < $account->hourly_limit;
    }

    private function accounts(): Builder
    {
        return CommunicationAccount::query()->where('workspace_key', $this->workspace->key());
    }

    private function assertWorkspace(CommunicationAccount $account): void
    {
        abort_unless($account->workspace_key === $this->workspace->key(), 404);
    }
}
