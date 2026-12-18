<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class RealtimeSettingsService
{
    private const CACHE_KEY = 'realtime_settings.resolved_config';

    private const CACHE_TTL = 300;

    private const SECRET_PATHS = [
        'reverb.app_secret',
        'pusher.app_secret',
    ];

    public function defaults(): array
    {
        $production = app()->environment('production');
        $appHost = parse_url((string) config('app.url'), PHP_URL_HOST) ?: 'localhost';

        return [
            'enabled' => false,
            'provider' => 'reverb',
            'use_env_config' => true,
            'reverb' => [
                'app_id' => '',
                'app_key' => '',
                'app_secret' => '',
                'host' => $production ? $appHost : 'localhost',
                'port' => 8080,
                'scheme' => $production ? 'https' : 'http',
            ],
            'pusher' => [
                'app_id' => '',
                'app_key' => '',
                'app_secret' => '',
                'cluster' => 'mt1',
                'host' => '',
                'port' => 443,
                'scheme' => 'https',
            ],
        ];
    }

    public function all(bool $runtime = false): array
    {
        $settings = $this->storedSettings();

        if (! is_array($settings) || $settings === []) {
            $notificationSettings = $this->storedNotificationSettings();
            $settings = is_array($notificationSettings) ? (array) data_get($notificationSettings, 'realtime', []) : [];
        }

        $settings = array_replace_recursive($this->defaults(), $settings);

        return $this->decryptSecrets($settings);
    }

    public function update(array $input): array
    {
        $settings = $this->storedSettings();

        if (! is_array($settings) || $settings === []) {
            $notificationSettings = $this->storedNotificationSettings();
            $settings = is_array($notificationSettings) ? (array) data_get($notificationSettings, 'realtime', []) : [];
        }

        $settings = array_replace_recursive($this->defaults(), is_array($settings) ? $settings : []);
        $input = array_replace_recursive($settings, $input);

        foreach (['enabled', 'use_env_config'] as $path) {
            data_set($input, $path, (bool) data_get($input, $path));
        }

        foreach ($this->secretPaths() as $path) {
            $newValue = (string) data_get($input, $path, '');
            $oldValue = (string) data_get($settings, $path, '');

            if ($newValue === '') {
                data_set($input, $path, $this->isEncrypted($oldValue) ? $oldValue : '');
                continue;
            }

            if (! $this->isEncrypted($newValue)) {
                data_set($input, $path, Crypt::encryptString($newValue));
            }
        }

        SiteSettingService::updateOrCreate('realtime_settings', $input);
        Cache::forget(self::CACHE_KEY);

        return $this->decryptSecrets($input);
    }

    public function clientConfig(): array
    {
        $resolved = $this->resolvedConfig();

        if (! $resolved['enabled']) {
            return ['enabled' => false];
        }

        return [
            'enabled' => true,
            'provider' => $resolved['provider'],
            'key' => data_get($resolved, 'config.app_key'),
            'cluster' => data_get($resolved, 'config.cluster'),
            'wsHost' => data_get($resolved, 'config.host'),
            'wsPort' => (int) data_get($resolved, 'config.port', $resolved['provider'] === 'reverb' ? 8080 : 443),
            'wssPort' => (int) data_get($resolved, 'config.port', 443),
            'forceTLS' => data_get($resolved, 'config.scheme', 'https') === 'https',
        ];
    }

    public function configureBroadcasting(): bool
    {
        $resolved = $this->resolvedConfig();

        if (! $resolved['enabled']) {
            config(['broadcasting.default' => 'null']);
            return false;
        }

        config(['broadcasting.default' => $resolved['provider']]);
        $this->configureConnection($resolved['provider'], $resolved['config']);

        return true;
    }

    private function resolvedConfig(): array
    {
        if (! $this->settingsTableReady()) {
            return $this->buildResolvedConfig();
        }

        return Cache::remember(self::CACHE_KEY, self::CACHE_TTL, fn (): array => $this->buildResolvedConfig());
    }

    private function buildResolvedConfig(): array
    {
        $settings = $this->all(true);

        if (! (bool) data_get($settings, 'enabled', false)) {
            return [
                'enabled' => false,
                'provider' => null,
                'config' => [],
            ];
        }

        $provider = $this->provider($settings);
        $config = $this->normalizeConfig($provider, $this->providerConfig($settings, $provider));

        return [
            'enabled' => $this->providerConfigured($provider, $config),
            'provider' => $provider,
            'config' => $config,
        ];
    }

    private function storedSettings(): array
    {
        if (! $this->settingsTableReady()) {
            return [];
        }

        $settings = site_settings('realtime_settings', [], null, true);

        return is_array($settings) ? $settings : [];
    }

    private function storedNotificationSettings(): array
    {
        if (! $this->settingsTableReady()) {
            return [];
        }

        $settings = site_settings('notification_settings', [], null, true);

        return is_array($settings) ? $settings : [];
    }

    private function settingsTableReady(): bool
    {
        return Schema::hasTable('site_settings');
    }

    private function provider(array $settings): string
    {
        $provider = (string) data_get($settings, 'provider', 'reverb');

        return in_array($provider, ['reverb', 'pusher'], true) ? $provider : 'reverb';
    }

    private function providerConfig(array $settings, string $provider): array
    {
        if ((bool) data_get($settings, 'use_env_config', true)) {
            return $this->envConfig($provider);
        }

        return (array) data_get($settings, $provider, []);
    }

    private function envConfig(string $provider): array
    {
        $connection = config("broadcasting.connections.{$provider}", []);
        $options = (array) data_get($connection, 'options', []);

        return [
            'app_id' => data_get($connection, 'app_id'),
            'app_key' => data_get($connection, 'key'),
            'app_secret' => data_get($connection, 'secret'),
            'cluster' => data_get($options, 'cluster'),
            'host' => data_get($options, 'host'),
            'port' => data_get($options, 'port'),
            'scheme' => data_get($options, 'scheme'),
        ];
    }

    private function providerConfigured(string $provider, array $config): bool
    {
        return filled(data_get($config, 'app_id'))
            && filled(data_get($config, 'app_key'))
            && filled(data_get($config, 'app_secret'))
            && ($provider === 'pusher' || filled(data_get($config, 'host')));
    }

    private function normalizeConfig(string $provider, array $config): array
    {
        $scheme = (string) data_get($config, 'scheme', $provider === 'reverb' ? 'http' : 'https');
        $cluster = (string) data_get($config, 'cluster', 'mt1');
        $host = (string) data_get($config, 'host', '');

        if ($provider === 'pusher' && $host === '') {
            $host = "api-{$cluster}.pusher.com";
        }

        return [
            'app_id' => data_get($config, 'app_id'),
            'app_key' => data_get($config, 'app_key'),
            'app_secret' => data_get($config, 'app_secret'),
            'cluster' => $provider === 'pusher' ? $cluster : null,
            'host' => $host,
            'port' => (int) data_get($config, 'port', $provider === 'reverb' ? 8080 : 443),
            'scheme' => $scheme,
        ];
    }

    private function configureConnection(string $provider, array $config): void
    {
        config([
            "broadcasting.connections.{$provider}.key" => data_get($config, 'app_key'),
            "broadcasting.connections.{$provider}.secret" => data_get($config, 'app_secret'),
            "broadcasting.connections.{$provider}.app_id" => data_get($config, 'app_id'),
            "broadcasting.connections.{$provider}.options.host" => data_get($config, 'host'),
            "broadcasting.connections.{$provider}.options.port" => data_get($config, 'port'),
            "broadcasting.connections.{$provider}.options.scheme" => data_get($config, 'scheme'),
            "broadcasting.connections.{$provider}.options.useTLS" => data_get($config, 'scheme') === 'https',
        ]);

        if ($provider === 'pusher') {
            config(["broadcasting.connections.pusher.options.cluster" => data_get($config, 'cluster')]);
        }

        if ($provider === 'reverb') {
            config([
                'reverb.apps.apps.0.app_id' => data_get($config, 'app_id'),
                'reverb.apps.apps.0.key' => data_get($config, 'app_key'),
                'reverb.apps.apps.0.secret' => data_get($config, 'app_secret'),
                'reverb.apps.apps.0.options.host' => data_get($config, 'host'),
                'reverb.apps.apps.0.options.port' => data_get($config, 'port'),
                'reverb.apps.apps.0.options.scheme' => data_get($config, 'scheme'),
                'reverb.apps.apps.0.options.useTLS' => data_get($config, 'scheme') === 'https',
            ]);
        }
    }

    private function decryptSecrets(array $settings): array
    {
        foreach ($this->secretPaths() as $path) {
            $value = (string) data_get($settings, $path, '');

            if ($this->isEncrypted($value)) {
                data_set($settings, $path, Crypt::decryptString($value));
            }
        }

        return $settings;
    }

    private function secretPaths(): array
    {
        return self::SECRET_PATHS;
    }

    private function isEncrypted(string $value): bool
    {
        return Str::startsWith($value, 'eyJpdiI6');
    }
}
