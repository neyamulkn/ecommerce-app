<?php

namespace Modules\Conversations\Services;

use App\Contracts\Inbox\WorkspaceContext;
use App\Models\InstalledPackage;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Modules\Conversations\Models\ChannelAccount;
use RuntimeException;
use Throwable;

/**
 * One-click "Connect with Facebook" for the business's own WhatsApp numbers,
 * Facebook Pages and Instagram accounts.
 *
 * The browser only ever holds the short-lived login code. The code is
 * exchanged here, the resulting tokens stay server side in an encrypted cache
 * entry, and the browser picks assets by id from that session.
 */
class MetaConnectService
{
    private const GRAPH_HOST = 'https://graph.facebook.com';

    private const SESSION_TTL_MINUTES = 15;

    /**
     * Messenger and Instagram Direct both arrive through the Page subscription.
     */
    private const PAGE_WEBHOOK_FIELDS = 'messages,messaging_postbacks,message_deliveries,message_reads,message_reactions';

    public function __construct(
        private readonly ChannelAccountService $accounts,
        private readonly WorkspaceContext $workspace,
    ) {}

    /**
     * Public values the browser needs to open the Facebook login dialog.
     */
    public function config(): array
    {
        $app = $this->app();

        return [
            'app_id' => $app['app_id'],
            'config_id' => $app['config_id'],
            'whatsapp_config_id' => $app['whatsapp_config_id'],
            'api_version' => $this->apiVersion(),
            'ready' => $app['app_id'] !== '' && $app['config_id'] !== '' && $app['app_secret'] !== '',
        ];
    }

    /**
     * Exchange the login code and list what the token can reach.
     *
     * WhatsApp Embedded Signup also reports the chosen WhatsApp Business
     * Account to the browser; those ids are merged in case the token's
     * granular scopes do not list them yet.
     *
     * @param  string[]  $wabaIds
     */
    public function discover(string $code, int $userId, array $wabaIds = []): array
    {
        $app = $this->requireApp();
        $token = $this->exchangeCode($app, $code);
        $token = $this->extendIfShortLived($app, $token);
        $granted = array_values(array_unique([
            ...$this->grantedTargets($app, $token),
            ...array_map('strval', $wabaIds),
        ]));

        $assets = [
            'whatsapp' => $this->whatsappNumbers($token, $granted),
            'pages' => $this->pages($token),
        ];

        $session = Str::random(40);
        Cache::put(
            $this->sessionKey($userId, $session),
            Crypt::encryptString(json_encode(['token' => $token, 'assets' => $assets])),
            now()->addMinutes(self::SESSION_TTL_MINUTES)
        );

        return ['session' => $session, 'assets' => $this->publicAssets($assets)];
    }

    /**
     * Save the selected assets as channel accounts, subscribe them to webhooks
     * and verify each one.
     *
     * @param  array{whatsapp?: string[], messenger?: string[], instagram?: string[], pin?: ?string}  $selection
     */
    public function connect(string $session, int $userId, array $selection): array
    {
        $app = $this->requireApp();
        $payload = $this->loadSession($userId, $session);
        $token = (string) $payload['token'];
        $assets = (array) $payload['assets'];
        $pin = $selection['pin'] ?? null;
        $results = [];

        $numbers = collect($assets['whatsapp'] ?? [])->keyBy('id');
        foreach ((array) ($selection['whatsapp'] ?? []) as $phoneId) {
            if ($number = $numbers->get($phoneId)) {
                $results[] = $this->connectWhatsApp($app, $token, $number, $pin, $userId);
            }
        }

        $pages = collect($assets['pages'] ?? [])->keyBy('id');
        $subscribedPages = [];
        foreach ((array) ($selection['messenger'] ?? []) as $pageId) {
            if ($page = $pages->get($pageId)) {
                $results[] = $this->connectPage($app, $page, 'messenger', $subscribedPages, $userId);
            }
        }

        $byInstagram = $pages->filter(fn (array $page): bool => filled($page['instagram']['id'] ?? null))
            ->keyBy(fn (array $page): string => (string) $page['instagram']['id']);
        foreach ((array) ($selection['instagram'] ?? []) as $instagramId) {
            if ($page = $byInstagram->get($instagramId)) {
                $results[] = $this->connectPage($app, $page, 'instagram', $subscribedPages, $userId);
            }
        }

        Cache::forget($this->sessionKey($userId, $session));

        return $results;
    }

    private function connectWhatsApp(array $app, string $token, array $number, ?string $pin, int $userId): array
    {
        $label = $number['verified_name'] ?: $number['display_phone_number'];
        $notes = [];

        try {
            $this->post($token, "{$number['waba_id']}/subscribed_apps");

            if (($number['status'] ?? '') !== 'CONNECTED') {
                if ($pin) {
                    $this->post($token, "{$number['id']}/register", ['messaging_product' => 'whatsapp', 'pin' => $pin]);
                } else {
                    $notes[] = 'This number is not registered with the Cloud API yet. Connect again with a 6-digit PIN to register it.';
                }
            }

            $account = $this->saveAccount([
                'label' => $label,
                'channel' => 'whatsapp',
                'external_id' => $number['id'],
                'waba_id' => $number['waba_id'],
                'display_phone_number' => $number['display_phone_number'],
                'access_token' => $token,
            ], $app, $userId);
        } catch (Throwable $exception) {
            return $this->failure('whatsapp', $label, $exception);
        }

        return $this->verify($account, $notes);
    }

    /**
     * Messenger and Instagram share the Page token and the Page subscription;
     * Instagram stores the linked Page id in waba_id for its subscription node.
     */
    private function connectPage(array $app, array $page, string $channel, array &$subscribedPages, int $userId): array
    {
        $isInstagram = $channel === 'instagram';
        $label = $isInstagram
            ? '@'.($page['instagram']['username'] ?? $page['instagram']['id'])
            : $page['name'];

        try {
            if (! in_array($page['id'], $subscribedPages, true)) {
                $this->post($page['access_token'], "{$page['id']}/subscribed_apps", [
                    'subscribed_fields' => self::PAGE_WEBHOOK_FIELDS,
                ]);
                $subscribedPages[] = $page['id'];
            }

            $account = $this->saveAccount([
                'label' => $label,
                'channel' => $channel,
                'external_id' => $isInstagram ? (string) $page['instagram']['id'] : $page['id'],
                'waba_id' => $isInstagram ? $page['id'] : null,
                'display_phone_number' => $isInstagram ? $page['name'] : null,
                'access_token' => $page['access_token'],
            ], $app, $userId);
        } catch (Throwable $exception) {
            return $this->failure($channel, $label, $exception);
        }

        return $this->verify($account);
    }

    /**
     * Reconnecting an existing account refreshes its token instead of failing
     * the unique check.
     */
    private function saveAccount(array $data, array $app, int $userId): ChannelAccount
    {
        $data += [
            'app_id' => $app['app_id'],
            'app_secret' => $app['app_secret'],
            'api_version' => $this->apiVersion(),
        ];

        $existing = ChannelAccount::query()
            ->where('channel', $data['channel'])
            ->where('external_id', $data['external_id'])
            ->first();

        if ($existing && $existing->workspace_key !== $this->workspace->key()) {
            throw new RuntimeException('This account is already connected in another workspace.');
        }

        return $existing
            ? $this->accounts->update($existing, $data, $userId)
            : $this->accounts->create($data, $userId);
    }

    private function verify(ChannelAccount $account, array $notes = []): array
    {
        $connection = $this->accounts->testConnection($account);
        $webhook = $this->accounts->verifyWebhook($account);

        return [
            'channel' => $account->channel,
            'label' => $account->label,
            'account_id' => $account->id,
            'success' => (bool) $connection['success'],
            'webhook_verified' => (bool) $webhook['success'],
            'message' => trim(implode(' ', [
                $connection['message'],
                $webhook['success'] ? '' : 'Webhook: '.$webhook['message'],
                ...$notes,
            ])),
        ];
    }

    private function failure(string $channel, string $label, Throwable $exception): array
    {
        return [
            'channel' => $channel,
            'label' => $label,
            'account_id' => null,
            'success' => false,
            'webhook_verified' => false,
            'message' => $exception->getMessage(),
        ];
    }

    private function exchangeCode(array $app, string $code): string
    {
        $response = Http::get($this->endpoint('oauth/access_token'), [
            'client_id' => $app['app_id'],
            'client_secret' => $app['app_secret'],
            'code' => $code,
        ]);

        return (string) $this->json($response, 'Facebook login could not be completed.')['access_token'];
    }

    /**
     * A plain user token lasts about an hour. The long-lived one lasts 60 days,
     * and Page tokens derived from it never expire. A system-user token from a
     * Facebook Login for Business configuration never expires and is kept as is.
     */
    private function extendIfShortLived(array $app, string $token): string
    {
        $debug = $this->debugToken($app, $token);

        if (($debug['type'] ?? '') !== 'USER' || (int) ($debug['expires_at'] ?? 0) === 0) {
            return $token;
        }

        $response = Http::get($this->endpoint('oauth/access_token'), [
            'grant_type' => 'fb_exchange_token',
            'client_id' => $app['app_id'],
            'client_secret' => $app['app_secret'],
            'fb_exchange_token' => $token,
        ]);

        return (string) ($response->json('access_token') ?: $token);
    }

    /**
     * WhatsApp Business Account ids the person granted in the dialog.
     *
     * @return string[]
     */
    private function grantedTargets(array $app, string $token): array
    {
        return collect($this->debugToken($app, $token)['granular_scopes'] ?? [])
            ->filter(fn (array $scope): bool => str_starts_with((string) ($scope['scope'] ?? ''), 'whatsapp_business'))
            ->flatMap(fn (array $scope): array => (array) ($scope['target_ids'] ?? []))
            ->map(fn ($id): string => (string) $id)
            ->unique()
            ->values()
            ->all();
    }

    private function debugToken(array $app, string $token): array
    {
        $response = Http::get($this->endpoint('debug_token'), [
            'input_token' => $token,
            'access_token' => $app['app_id'].'|'.$app['app_secret'],
        ]);

        return (array) $response->json('data', []);
    }

    private function whatsappNumbers(string $token, array $wabaIds): array
    {
        if ($wabaIds === []) {
            $wabaIds = $this->ownedWabaIds($token);
        }

        $numbers = [];

        foreach ($wabaIds as $wabaId) {
            $response = Http::withToken($token)->get($this->endpoint("{$wabaId}/phone_numbers"), [
                'fields' => 'id,display_phone_number,verified_name,status,code_verification_status',
            ]);

            if ($response->failed()) {
                continue;
            }

            foreach ((array) $response->json('data', []) as $number) {
                $numbers[] = [
                    'id' => (string) $number['id'],
                    'waba_id' => (string) $wabaId,
                    'display_phone_number' => (string) ($number['display_phone_number'] ?? ''),
                    'verified_name' => (string) ($number['verified_name'] ?? ''),
                    'status' => (string) ($number['status'] ?? ''),
                ];
            }
        }

        return $numbers;
    }

    /**
     * Fallback when the token carries no granular scopes: walk the businesses
     * the person can see.
     *
     * @return string[]
     */
    private function ownedWabaIds(string $token): array
    {
        $businesses = Http::withToken($token)->get($this->endpoint('me/businesses'), ['fields' => 'id', 'limit' => 50]);
        $ids = [];

        foreach ((array) $businesses->json('data', []) as $business) {
            $response = Http::withToken($token)->get(
                $this->endpoint("{$business['id']}/owned_whatsapp_business_accounts"),
                ['fields' => 'id', 'limit' => 50]
            );

            foreach ((array) $response->json('data', []) as $waba) {
                $ids[] = (string) $waba['id'];
            }
        }

        return array_values(array_unique($ids));
    }

    private function pages(string $token): array
    {
        $response = Http::withToken($token)->get($this->endpoint('me/accounts'), [
            'fields' => 'id,name,access_token,instagram_business_account{id,username,name}',
            'limit' => 100,
        ]);

        return collect($response->json('data', []))
            ->filter(fn (array $page): bool => filled($page['access_token'] ?? null))
            ->map(fn (array $page): array => [
                'id' => (string) $page['id'],
                'name' => (string) ($page['name'] ?? $page['id']),
                'access_token' => (string) $page['access_token'],
                'instagram' => isset($page['instagram_business_account']['id']) ? [
                    'id' => (string) $page['instagram_business_account']['id'],
                    'username' => $page['instagram_business_account']['username'] ?? null,
                ] : null,
            ])
            ->values()
            ->all();
    }

    /**
     * What the browser may see: ids and names, never tokens.
     */
    private function publicAssets(array $assets): array
    {
        $connected = ChannelAccount::query()
            ->where('workspace_key', $this->workspace->key())
            ->get(['channel', 'external_id'])
            ->map(fn (ChannelAccount $account): string => $account->channel.':'.$account->external_id)
            ->all();
        $isConnected = fn (string $channel, string $id): bool => in_array("{$channel}:{$id}", $connected, true);

        $pages = collect($assets['pages']);

        return [
            'whatsapp' => collect($assets['whatsapp'])->map(fn (array $number): array => [
                ...$number,
                'connected' => $isConnected('whatsapp', $number['id']),
            ])->all(),
            'messenger' => $pages->map(fn (array $page): array => [
                'id' => $page['id'],
                'name' => $page['name'],
                'connected' => $isConnected('messenger', $page['id']),
            ])->values()->all(),
            'instagram' => $pages->filter(fn (array $page): bool => $page['instagram'] !== null)
                ->map(fn (array $page): array => [
                    'id' => $page['instagram']['id'],
                    'username' => $page['instagram']['username'],
                    'page_name' => $page['name'],
                    'connected' => $isConnected('instagram', $page['instagram']['id']),
                ])->values()->all(),
        ];
    }

    private function post(string $token, string $path, array $payload = []): array
    {
        return $this->json(
            Http::withToken($token)->asForm()->post($this->endpoint($path), $payload),
            'Meta rejected the request.'
        );
    }

    private function json(Response $response, string $fallback): array
    {
        if ($response->failed()) {
            throw new RuntimeException((string) ($response->json('error.message') ?: $fallback));
        }

        return (array) $response->json();
    }

    private function loadSession(int $userId, string $session): array
    {
        $payload = Cache::get($this->sessionKey($userId, $session));

        if (! $payload) {
            throw new RuntimeException('The Facebook session has expired. Click "Connect with Facebook" again.');
        }

        return (array) json_decode(Crypt::decryptString($payload), true);
    }

    private function sessionKey(int $userId, string $session): string
    {
        return "conversations:meta-connect:{$this->workspace->key()}:{$userId}:{$session}";
    }

    private function requireApp(): array
    {
        $app = $this->app();

        if ($app['app_id'] === '' || $app['app_secret'] === '') {
            throw new RuntimeException('Add the Meta App ID, App Secret and Configuration ID in Conversation Settings → Webhook Setup first.');
        }

        return $app;
    }

    private function app(): array
    {
        $settings = (array) data_get(
            InstalledPackage::query()->where('slug', 'conversations')->value('settings'),
            'meta_app',
            []
        );
        $secret = (string) ($settings['app_secret'] ?? '');

        try {
            $secret = $secret !== '' ? Crypt::decryptString($secret) : '';
        } catch (Throwable) {
            $secret = '';
        }

        return [
            'app_id' => (string) ($settings['app_id'] ?? ''),
            'config_id' => (string) ($settings['config_id'] ?? ''),
            'whatsapp_config_id' => (string) ($settings['whatsapp_config_id'] ?? ''),
            'app_secret' => $secret,
        ];
    }

    private function apiVersion(): string
    {
        return (string) config('services.meta.graph_api_version', 'v23.0');
    }

    private function endpoint(string $path): string
    {
        return self::GRAPH_HOST.'/'.$this->apiVersion().'/'.ltrim($path, '/');
    }
}
