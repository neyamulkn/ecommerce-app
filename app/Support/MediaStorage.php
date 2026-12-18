<?php

namespace App\Support;

use App\Models\MediaStorageProfile;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

class MediaStorage
{
    protected static ?array $settingsCache = null;

    protected static array $filesystemCache = [];

    protected static array $profileCache = [];

    protected const PUBLIC_ROOT = 'app/public';

    protected const PUBLIC_URL = '/storage';

    protected const LOCAL_ROOT = 'app/private';

    protected const LOCAL_URL = '/private-media';

    public static function settings(): array
    {
        if (static::$settingsCache !== null) {
            return static::$settingsCache;
        }

        $saved = site_settings('media_settings', [], null, true);

        static::$settingsCache = is_array($saved) ? $saved : [];

        return static::$settingsCache;
    }

    public static function diskName(?string $disk = null): string
    {
        $resolved = $disk ?: data_get(static::settings(), 'disk', 'public');

        return in_array($resolved, ['public', 'local', 's3'], true) ? $resolved : 'public';
    }

    public static function filesystem(?string $disk = null): FilesystemAdapter
    {
        $diskName = static::diskName($disk);

        if (isset(static::$filesystemCache[$diskName])) {
            return static::$filesystemCache[$diskName];
        }

        $settings = static::settings();

        if ($diskName === 's3') {
            return static::$filesystemCache[$diskName] = Storage::build([
                'driver' => 's3',
                'key' => (string) data_get($settings, 'storage.s3.key', ''),
                'secret' => (string) data_get($settings, 'storage.s3.secret', ''),
                'region' => (string) data_get($settings, 'storage.s3.region', 'us-east-1'),
                'bucket' => (string) data_get($settings, 'storage.s3.bucket', ''),
                'url' => static::normalizeUrl(data_get($settings, 'storage.s3.url', '')),
                'endpoint' => static::normalizeUrl(data_get($settings, 'storage.s3.endpoint', '')),
                'use_path_style_endpoint' => (bool) data_get($settings, 'storage.s3.use_path_style_endpoint', false),
                'throw' => false,
                'report' => false,
            ]);
        }

        if ($diskName === 'local') {
            return static::$filesystemCache[$diskName] = Storage::build([
                'driver' => 'local',
                'root' => static::resolveRoot(static::LOCAL_ROOT),
                'url' => static::normalizeRelativeUrl(static::LOCAL_URL),
                'visibility' => 'private',
                'throw' => false,
                'report' => false,
            ]);
        }

        return static::$filesystemCache[$diskName] = Storage::build([
            'driver' => 'local',
            'root' => static::resolveRoot(static::PUBLIC_ROOT),
            'url' => static::normalizeRelativeUrl(static::PUBLIC_URL),
            'visibility' => 'public',
            'throw' => false,
            'report' => false,
        ]);
    }

    public static function defaultProfile(string $purpose = MediaStorageProfile::PURPOSE_PUBLIC): MediaStorageProfile
    {
        $cacheKey = "default:{$purpose}";

        if (isset(static::$profileCache[$cacheKey])) {
            return static::$profileCache[$cacheKey];
        }

        $profile = MediaStorageProfile::query()
            ->where('purpose', $purpose)
            ->where('is_default', true)
            ->where('is_active', true)
            ->first();

        if (! $profile) {
            throw new RuntimeException("No active default {$purpose} media storage profile is configured.");
        }

        return static::$profileCache[$cacheKey] = $profile;
    }

    public static function profile(int $profileId): MediaStorageProfile
    {
        if (isset(static::$profileCache[$profileId])) {
            return static::$profileCache[$profileId];
        }

        $profile = MediaStorageProfile::query()->find($profileId);

        if (! $profile) {
            throw new RuntimeException("Media storage profile [{$profileId}] was not found.");
        }

        return static::$profileCache[$profileId] = $profile;
    }

    public static function filesystemForProfile(int|MediaStorageProfile $profile): FilesystemAdapter
    {
        $profile = is_int($profile) ? static::profile($profile) : $profile;
        $cacheKey = "profile:{$profile->id}";

        if (isset(static::$filesystemCache[$cacheKey])) {
            return static::$filesystemCache[$cacheKey];
        }

        // Built-in local profiles always use the application's fixed storage roots.
        // Their legacy configuration may have been encrypted with an older APP_KEY.
        $isBuiltInLocalProfile = ($profile->slug === MediaStorageProfile::PUBLIC_LOCAL_SLUG && $profile->driver === 'public')
            || ($profile->slug === MediaStorageProfile::PRIVATE_LOCAL_SLUG && $profile->driver === 'local');
        $configuration = $isBuiltInLocalProfile ? [] : ($profile->configuration ?? []);

        if ($profile->driver === 's3') {
            return static::$filesystemCache[$cacheKey] = Storage::build([
                'driver' => 's3',
                'key' => (string) data_get($configuration, 'key', ''),
                'secret' => (string) data_get($configuration, 'secret', ''),
                'region' => (string) data_get($configuration, 'region', 'us-east-1'),
                'bucket' => (string) data_get($configuration, 'bucket', ''),
                'url' => static::normalizeUrl($profile->base_url),
                'endpoint' => static::normalizeUrl(data_get($configuration, 'endpoint')),
                'use_path_style_endpoint' => (bool) data_get($configuration, 'use_path_style_endpoint', false),
                'throw' => true,
                'report' => true,
            ]);
        }

        $defaultRoot = $profile->driver === 'local' ? static::LOCAL_ROOT : static::PUBLIC_ROOT;

        return static::$filesystemCache[$cacheKey] = Storage::build([
            'driver' => 'local',
            'root' => static::resolveRoot((string) data_get($configuration, 'root', $defaultRoot)),
            'url' => static::normalizeRelativeUrl($profile->base_url ?: ($profile->driver === 'local' ? static::LOCAL_URL : static::PUBLIC_URL)),
            'visibility' => $profile->purpose === MediaStorageProfile::PURPOSE_PRIVATE ? 'private' : 'public',
            'throw' => true,
            'report' => true,
        ]);
    }

    public static function url(?string $path, ?string $disk = null, ?int $profileId = null): ?string
    {
        if (! $path) {
            return null;
        }

        if ($profileId) {
            $profile = static::profile($profileId);

            if ($profile->driver === 's3') {
                return static::filesystemForProfile($profile)->url($path);
            }

            $baseUrl = $profile->base_url
                ?: ($profile->driver === 'local' ? static::LOCAL_URL : static::PUBLIC_URL);

            return rtrim(static::normalizeRelativeUrl($baseUrl), '/').'/'.ltrim($path, '/');
        }

        $diskName = static::diskName($disk);

        if ($diskName === 's3') {
            return static::filesystem('s3')->url($path);
        }

        $baseUrl = $diskName === 'local'
            ? static::normalizeRelativeUrl(static::LOCAL_URL)
            : static::normalizeRelativeUrl(static::PUBLIC_URL);

        return rtrim($baseUrl, '/').'/'.ltrim($path, '/');
    }

    public static function configurationErrors(?string $disk = null): array
    {
        $diskName = static::diskName($disk);
        $settings = static::settings();

        if ($diskName === 's3') {
            $provider = (string) data_get($settings, 'storage.s3.provider', 'aws');
            $required = [
                'storage.s3.key' => 'Access key is required.',
                'storage.s3.secret' => 'Secret key is required.',
                'storage.s3.region' => 'Region is required.',
                'storage.s3.bucket' => 'Bucket is required.',
            ];

            if ($provider !== 'aws') {
                $required['storage.s3.endpoint'] = 'Endpoint is required for this S3-compatible storage provider.';
            }

            return collect($required)
                ->filter(fn ($message, $path) => trim((string) data_get($settings, $path, '')) === '')
                ->values()
                ->all();
        }

        return [];
    }

    public static function flushCache(): void
    {
        static::$settingsCache = null;
        static::$filesystemCache = [];
        static::$profileCache = [];
    }

    public static function absolutePath(string $path, ?string $disk = null): string
    {
        $diskName = static::diskName($disk);
        $settings = static::settings();

        $root = match ($diskName) {
            'local' => static::resolveRoot(static::LOCAL_ROOT),
            'public' => static::resolveRoot(static::PUBLIC_ROOT),
            default => static::resolveRoot(static::PUBLIC_ROOT),
        };

        return rtrim($root, '\\/').DIRECTORY_SEPARATOR.ltrim(str_replace(['/', '\\'], DIRECTORY_SEPARATOR, $path), '\\/');
    }

    protected static function resolveRoot(string $root): string
    {
        $normalized = trim($root);

        if ($normalized === '') {
            return storage_path('app/public');
        }

        if (preg_match('/^[A-Za-z]:[\\\\\\/]/', $normalized) || str_starts_with($normalized, DIRECTORY_SEPARATOR)) {
            return $normalized;
        }

        return storage_path(trim($normalized, '\\/'));
    }

    protected static function normalizeUrl($url): ?string
    {
        $value = trim((string) $url);

        return $value !== '' ? rtrim($value, '/') : null;
    }

    protected static function normalizeRelativeUrl(string $url): string
    {
        $value = trim($url);

        if ($value === '') {
            return '';
        }

        return str_starts_with($value, 'http://') || str_starts_with($value, 'https://')
            ? rtrim($value, '/')
            : '/'.trim($value, '/');
    }
}
