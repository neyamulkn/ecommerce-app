<?php

namespace App\Support\Runtime;

use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class AuthorityClient
{
    public function __construct(
        private readonly CertificateVerifier $verifier,
        private readonly ServerProfile $server,
        private readonly RuntimeEndpointGuard $endpoints,
    ) {}

    public function activate(array $data): array
    {
        $response = Http::asJson()
            ->acceptJson()
            ->timeout(max(5, (int) config('runtime.authority_timeout', 20)))
            ->post($this->endpoint('runtime.authority_url', 'installation authority'), [
                'access_code' => $data['access_code'],
                'product_slug' => (string) config('runtime.product_slug'),
                'customer_email' => $data['customer_email'] ?? null,
                'domain' => $data['domain'],
                'installation_id' => $data['installation_id'],
                'client_ip' => $data['client_ip'] ?? null,
                'browser_user_agent' => $data['browser_user_agent'] ?? null,
                'browser_timezone' => $data['browser_timezone'] ?? null,
                'browser_language' => $data['browser_language'] ?? null,
                'app_version' => (string) config('runtime.release', '1.0.0'),
                'php_version' => PHP_VERSION,
                'server' => $this->server->snapshot(),
                'installed_packages' => [],
            ]);

        if (! $response->successful()) {
            $this->throwAuthorityFailure($response);
        }

        return $this->verifiedCertificate($response, $data['domain'], $data['installation_id']);
    }

    public function heartbeat(array $state, string $domain): array
    {
        $response = $this->authorizedRequest(
            'runtime.heartbeat_url',
            'installation heartbeat',
            $state,
            $domain,
        );

        if (! $response->successful()) {
            $this->throwAuthorityFailure($response);
        }

        return $this->verifiedCertificate(
            $response,
            $domain,
            (string) ($state['installation_id'] ?? ''),
        );
    }

    public function installationCompleted(array $state, string $domain, array $admin): void
    {
        $endpoint = $this->endpoint('runtime.completion_url', 'installation completion');
        $response = Http::asJson()
            ->acceptJson()
            ->connectTimeout(max(1, (int) config('runtime.heartbeat_connect_timeout', 3)))
            ->timeout(8)
            ->post($endpoint, [
                'installation_id' => (string) ($state['installation_id'] ?? ''),
                'domain' => $domain,
                'certificate' => (string) ($state['certificate'] ?? ''),
                'signature' => (string) ($state['signature'] ?? ''),
                'site_url' => rtrim((string) ($state['application']['url'] ?? config('app.url')), '/'),
                'admin_name' => (string) ($admin['name'] ?? ''),
                'admin_email' => (string) ($admin['email'] ?? ''),
            ]);

        if (! $response->successful() || $response->json('success') !== true) {
            throw new RuntimeException('The central portal could not send the installation email.');
        }
    }

    public function deactivate(array $state, string $domain): void
    {
        $response = $this->authorizedRequest(
            'runtime.deactivation_url',
            'installation deactivation',
            $state,
            $domain,
        );

        if (! $response->successful()) {
            $this->throwAuthorityFailure($response);
        }

        if ($response->json('success') !== true) {
            throw new RuntimeException('The installation authority did not confirm deactivation.');
        }
    }

    /**
     * @return array{revision: string, modules: array<int, array<string, mixed>>, addons: array<int, array<string, mixed>>}
     */
    public function moduleCatalog(array $state, string $domain): array
    {
        $response = $this->authorizedRequest(
            'runtime.catalog_url',
            'module catalog',
            $state,
            $domain,
        );

        if (! $response->successful()) {
            $this->throwAuthorityFailure($response);
        }

        $data = $response->json('data');

        if (! is_array($data)
            || ! is_array($data['modules'] ?? null)
            || ! is_array($data['addons'] ?? null)) {
            throw new RuntimeException('The installation authority returned an invalid package catalog.');
        }

        return [
            'revision' => (string) ($data['revision'] ?? ''),
            'modules' => array_values($data['modules']),
            'addons' => array_values($data['addons']),
            // Authorities that predate themes do not send the collection.
            'themes' => array_values((array) ($data['themes'] ?? [])),
        ];
    }

    /**
     * @return array{claimed: bool, already_entitled: bool, slug: string, type: string}
     */
    public function claimFreePackage(array $state, string $domain, string $slug): array
    {
        $baseUrl = rtrim($this->endpoint('runtime.package_claim_url', 'package claim'), '/');
        $response = $this->authorizedPost(
            $baseUrl.'/'.rawurlencode($slug).'/claim',
            $state,
            $domain,
        );

        if (! $response->successful()) {
            $this->throwAuthorityFailure($response);
        }

        $data = $response->json('data');

        if (! is_array($data) || (string) ($data['slug'] ?? '') !== $slug) {
            throw new RuntimeException('The installation authority returned an invalid package claim.');
        }

        return $data;
    }

    private function authorizedRequest(string $configKey, string $label, array $state, string $domain): Response
    {
        return $this->authorizedPost($this->endpoint($configKey, $label), $state, $domain);
    }

    private function authorizedPost(string $endpoint, array $state, string $domain): Response
    {
        return Http::asJson()
            ->acceptJson()
            ->connectTimeout(max(1, (int) config('runtime.heartbeat_connect_timeout', 3)))
            ->timeout(max(2, (int) config('runtime.heartbeat_timeout', 5)))
            ->post($endpoint, [
                'installation_id' => (string) ($state['installation_id'] ?? ''),
                'domain' => $domain,
                'app_version' => (string) config('runtime.release', '1.0.0'),
                'php_version' => PHP_VERSION,
                'server' => $this->server->snapshot(),
                'installed_packages' => $this->installedPackages($state),
                'certificate' => (string) ($state['certificate'] ?? ''),
                'signature' => (string) ($state['signature'] ?? ''),
            ]);
    }

    private function throwAuthorityFailure(Response $response): never
    {
        $message = (string) ($response->json('message') ?: 'The installation authority rejected this installation.');

        if ($response->status() === 429) {
            throw new AuthorityRateLimitedException(
                max(1, (int) ($response->header('Retry-After') ?: 60)),
            );
        }

        if ($response->clientError() && ! in_array($response->status(), [408, 429], true)) {
            throw new AuthorityRejectedException($message);
        }

        throw new RuntimeException('The installation authority is temporarily unavailable.');
    }

    private function verifiedCertificate(Response $response, string $domain, string $installationId): array
    {
        $payload = $response->json('data', $response->json());
        $certificate = is_array($payload) ? (string) ($payload['certificate'] ?? '') : '';
        $signature = is_array($payload) ? (string) ($payload['signature'] ?? '') : '';

        if ($certificate === '' || $signature === '') {
            throw new RuntimeException('The installation authority returned an incomplete certificate.');
        }

        $certificatePayload = $this->verifier->verify($certificate, $signature, $domain, $installationId);

        return [
            'certificate' => $certificate,
            'signature' => $signature,
            'payload' => $certificatePayload,
        ];
    }

    private function endpoint(string $configKey, string $label): string
    {
        $endpoint = trim((string) config($configKey));

        if ($endpoint === '') {
            throw new RuntimeException("The {$label} URL is not configured.");
        }

        $this->endpoints->ensureAllowed($endpoint, $label);

        return $endpoint;
    }

    /**
     * @return array<int, array{type: string, slug: string, version: string}>
     */
    private function installedPackages(array $state): array
    {
        return collect($state['installed_packages'] ?? [])
            ->filter(fn (mixed $package): bool => is_array($package))
            ->map(fn (array $package): array => [
                'type' => (string) ($package['type'] ?? ''),
                'slug' => (string) ($package['slug'] ?? ''),
                'version' => (string) ($package['version'] ?? ''),
            ])
            ->filter(fn (array $package): bool => in_array($package['type'], ['module', 'addon'], true)
                && $package['slug'] !== ''
                && $package['version'] !== '')
            ->values()
            ->all();
    }
}
