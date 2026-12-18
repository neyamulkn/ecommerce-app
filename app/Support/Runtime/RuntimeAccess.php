<?php

namespace App\Support\Runtime;

use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Throwable;

class RuntimeAccess
{
    public function __construct(private readonly CertificateVerifier $verifier) {}

    public function snapshot(array $payload, string $certificate, string $signature, string $domain): array
    {
        $validUntil = CarbonImmutable::parse((string) $payload['valid_until'])
            ->addHours(max(0, (int) config('runtime.certificate_grace_hours', 72)))
            ->getTimestamp();
        $licenseExpiresAt = $this->optionalTimestamp($payload['license_expires_at'] ?? null);

        if ($licenseExpiresAt !== null) {
            $validUntil = min($validUntil, $licenseExpiresAt);
        }

        return [
            'status' => 'active',
            'valid_until' => $validUntil,
            'fingerprint' => $this->fingerprint($certificate, $signature),
            'trust_fingerprint' => $this->verifier->trustFingerprint(),
            'domain' => $this->verifier->normalizeDomain($domain),
        ];
    }

    public function isUsable(array $state, Request|string $requestOrDomain): bool
    {
        $domain = $requestOrDomain instanceof Request
            ? $requestOrDomain->getHost()
            : $requestOrDomain;
        $snapshot = (array) ($state['validation'] ?? []);

        try {
            $claims = $this->verifier->claims((string) ($state['certificate'] ?? ''));
        } catch (Throwable) {
            return false;
        }

        $normalizedDomain = $this->verifier->normalizeDomain($domain);

        return ($snapshot['status'] ?? null) === 'active'
            && $this->hasCurrentTrust($state)
            && (int) ($snapshot['valid_until'] ?? 0) >= time()
            && hash_equals(
                (string) ($snapshot['fingerprint'] ?? ''),
                $this->fingerprint(
                    (string) ($state['certificate'] ?? ''),
                    (string) ($state['signature'] ?? ''),
                ),
            )
            && hash_equals(
                (string) ($snapshot['domain'] ?? ''),
                $normalizedDomain,
            )
            && ($claims['status'] ?? null) === 'active'
            && (string) config('runtime.product_slug') !== ''
            && hash_equals((string) config('runtime.product_slug'), (string) ($claims['product_slug'] ?? ''))
            && hash_equals(
                (string) ($state['installation_id'] ?? ''),
                (string) ($claims['installation_id'] ?? ''),
            )
            && hash_equals(
                $normalizedDomain,
                $this->verifier->normalizeDomain((string) ($claims['domain'] ?? '')),
            );
    }

    private function fingerprint(string $certificate, string $signature): string
    {
        return hash('sha256', $certificate."\0".$signature);
    }

    public function hasCurrentTrust(array $state): bool
    {
        return hash_equals(
            $this->verifier->trustFingerprint(),
            (string) ($state['validation']['trust_fingerprint'] ?? ''),
        );
    }

    private function optionalTimestamp(mixed $value): ?int
    {
        if (! is_string($value) || trim($value) === '') {
            return null;
        }

        return CarbonImmutable::parse($value)->getTimestamp();
    }
}
