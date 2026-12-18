<?php

namespace App\Support\Runtime;

use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

class RuntimeLicenseManagement
{
    public function __construct(
        private readonly RuntimeState $state,
        private readonly CertificateVerifier $verifier,
        private readonly RuntimeHeartbeat $heartbeat,
        private readonly AuthorityClient $authority,
    ) {}

    public function overview(string $domain): array
    {
        $state = $this->state->read();
        $status = (string) ($state['validation']['status'] ?? 'unknown');
        $claims = [];

        if ($status === 'active') {
            try {
                $claims = $this->verifier->verify(
                    (string) ($state['certificate'] ?? ''),
                    (string) ($state['signature'] ?? ''),
                    $domain,
                    (string) ($state['installation_id'] ?? ''),
                    true,
                );
            } catch (Throwable) {
                $status = 'verification_required';
            }
        }

        $productSlug = collect($claims['entitlements'] ?? [])->last();
        $keyHint = (string) ($state['access_code_hint'] ?? '');

        return [
            'status' => $status,
            'product' => is_string($productSlug) && $productSlug !== '' ? Str::headline($productSlug) : null,
            'key_masked' => $keyHint !== '' ? '****-'.$keyHint : null,
            'key' => filled($state['license_key'] ?? null) ? (string) $state['license_key'] : null,
            'domain' => $domain,
            'expires_at' => $claims['license_expires_at'] ?? null,
            'last_sync_at' => $state['heartbeat']['last_success_at'] ?? null,
            'can_sync' => $status !== 'disconnected' && ! empty($state['certificate']),
        ];
    }

    public function sync(string $domain): string
    {
        return $this->heartbeat->refreshIfDue($domain, true);
    }

    public function disconnect(string $domain): void
    {
        $state = $this->state->read();

        if (($state['status'] ?? null) !== 'installed'
            || empty($state['certificate'])
            || empty($state['signature'])) {
            throw new RuntimeException('This site does not have an active license to release.');
        }

        $this->authority->deactivate($state, $domain);
        $this->state->disconnectLicense();
    }
}
