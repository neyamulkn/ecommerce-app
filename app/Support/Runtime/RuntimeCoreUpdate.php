<?php

namespace App\Support\Runtime;

use App\Services\SystemUpdateService;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class RuntimeCoreUpdate
{
    public function __construct(
        private readonly RuntimeState $state,
        private readonly SystemUpdateService $updates,
        private readonly RuntimeLicensedPackageUpdater $packages,
        private readonly RuntimeHeartbeat $heartbeat,
        private readonly RuntimeEndpointGuard $endpoints,
    ) {}

    public function checkAvailableUpdates(string $domain): array
    {
        $syncResult = $this->heartbeat->refreshIfDue($domain, true);

        if ($syncResult !== RuntimeHeartbeat::RESULT_REFRESHED) {
            $message = match ($syncResult) {
                RuntimeHeartbeat::RESULT_UNAVAILABLE => 'The license service is temporarily unavailable. No update check was completed.',
                RuntimeHeartbeat::RESULT_BUSY => 'A license check is already running. Please try again shortly.',
                RuntimeHeartbeat::RESULT_REJECTED => 'License verification is required before checking updates.',
                default => 'The license could not be refreshed. No update check was completed.',
            };

            throw new RuntimeException($message);
        }

        $core = $this->check($domain);
        $componentUpdates = $this->packages->availableUpdates($domain);

        return [
            ...$core,
            'license_synced' => true,
            'component_updates' => $componentUpdates,
            'message' => $core['next_version'] || $componentUpdates['total'] > 0
                ? 'License refreshed. Updates are available for your site.'
                : 'License refreshed. Your core and installed components are up to date.',
        ];
    }

    public function check(string $domain): array
    {
        $response = $this->request('catalog/core', $domain);

        if (! $response->successful()) {
            throw new RuntimeException('The central portal could not check for core updates.');
        }

        $release = (array) $response->json('data', []);
        $current = $this->updates->currentVersion();
        $latest = (string) ($release['version'] ?? $current);
        $available = $latest !== '' && version_compare($latest, $current, '>');

        return [
            'status' => true,
            'message' => $available ? 'A new core update is available.' : 'You already have the latest version installed.',
            'latest_version' => $latest,
            'next_version' => $available ? $latest : null,
            'version' => $available ? $latest : null,
            'min_required_version' => $release['minimum_app_version'] ?? null,
            'minimum_php_version' => $release['minimum_php_version'] ?? null,
            'download_url' => $available ? 'central-authority' : null,
            'changelog' => array_values(array_filter(preg_split('/\r\n|\r|\n/', (string) ($release['release_notes'] ?? '')) ?: [])),
            'instructions' => [],
        ];
    }

    public function install(string $domain, mixed $user, mixed $request): array
    {
        $path = storage_path('app/.runtime/packages/'.uniqid('core_', true).'.zip');
        File::ensureDirectoryExists(dirname($path));

        try {
            $response = $this->request('packages/core', $domain, $path);

            if (! $response->successful() || ! File::exists($path)) {
                throw new RuntimeException('The central portal could not provide the core update package.');
            }

            $expected = strtolower(trim($response->header('X-Package-SHA256')));
            $actual = hash_file('sha256', $path);

            if ($expected === '' || ! is_string($actual) || ! hash_equals($expected, strtolower($actual))) {
                throw new RuntimeException('The core update package failed its integrity check.');
            }

            $result = $this->updates->installFromZip($path, 'auto', $user, $request);

            return $this->packages->appendToUpdateResult($result, $domain);
        } finally {
            File::delete($path);
        }
    }

    private function request(string $path, string $domain, ?string $sink = null): Response
    {
        $catalogUrl = (string) config('runtime.catalog_url');
        $base = preg_replace('#/catalog/modules/?$#', '', $catalogUrl);

        if (! is_string($base) || $base === $catalogUrl) {
            throw new RuntimeException('The central core update URL is not configured.');
        }

        $url = rtrim($base, '/').'/'.$path;

        $this->endpoints->ensureAllowed($url, 'central core update URL');

        $state = $this->state->read();
        $http = Http::asJson()->acceptJson()->connectTimeout(3)->timeout($sink === null ? 10 : 120);

        if ($sink !== null) {
            $http = $http->accept('application/zip')->withOptions(['sink' => $sink]);
        }

        return $http->post($url, [
            'installation_id' => (string) ($state['installation_id'] ?? ''),
            'domain' => $domain,
            'app_version' => (string) config('runtime.release', '1.0.0'),
            'php_version' => PHP_VERSION,
            'certificate' => (string) ($state['certificate'] ?? ''),
            'signature' => (string) ($state['signature'] ?? ''),
        ]);
    }
}
