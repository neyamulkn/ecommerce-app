<?php

namespace App\Support\Runtime;

use Carbon\CarbonImmutable;
use RuntimeException;

class CertificateVerifier
{
    public function verify(
        string $certificate,
        string $signature,
        string $expectedDomain,
        string $expectedInstallationId,
        bool $allowGrace = false,
    ): array {
        if (! function_exists('openssl_verify')) {
            throw new RuntimeException('The OpenSSL extension is required to verify the installation certificate.');
        }

        $decodedSignature = base64_decode(trim($signature), true);

        if (! is_string($decodedSignature) || $decodedSignature === '') {
            throw new RuntimeException('The installation certificate signature is invalid.');
        }

        $payload = $this->claims($certificate);
        $keys = $this->trustedKeys();
        // Unverified kid only selects a locally trusted key; it grants no access.
        if (array_key_exists('kid', $payload)) {
            $kid = $payload['kid'];
            if (! is_string($kid) || ! isset($keys[$kid])) {
                throw new RuntimeException('The installation certificate signing key is not trusted.');
            }
            $keys = [$keys[$kid]];
        }

        $verified = false;
        foreach ($keys as $encodedKey) {
            $pem = is_string($encodedKey) ? base64_decode(trim($encodedKey), true) : false;
            $key = is_string($pem) && $pem !== '' ? openssl_pkey_get_public($pem) : false;
            if ($key !== false && openssl_verify($certificate, $decodedSignature, $key, OPENSSL_ALGO_SHA256) === 1) {
                $verified = true;
                break;
            }
        }

        if (! $verified) {
            throw new RuntimeException('The installation certificate could not be verified.');
        }

        if (($payload['status'] ?? null) !== 'active') {
            throw new RuntimeException('This installation is not active.');
        }

        $expectedProduct = (string) config('runtime.product_slug');

        if ($expectedProduct === '' || ! hash_equals($expectedProduct, (string) ($payload['product_slug'] ?? ''))) {
            throw new RuntimeException('This license belongs to a different product.');
        }

        if (! hash_equals($expectedInstallationId, (string) ($payload['installation_id'] ?? ''))) {
            throw new RuntimeException('The installation certificate belongs to another installation.');
        }

        if (! hash_equals($this->normalizeDomain($expectedDomain), $this->normalizeDomain((string) ($payload['domain'] ?? '')))) {
            throw new RuntimeException('The installation certificate belongs to another domain.');
        }

        $licenseExpiresAt = $payload['license_expires_at'] ?? null;

        if (is_string($licenseExpiresAt) && trim($licenseExpiresAt) !== '' && CarbonImmutable::parse($licenseExpiresAt)->isPast()) {
            throw new RuntimeException('This license has expired.');
        }

        $validUntil = $payload['valid_until'] ?? null;

        if (! is_string($validUntil) || trim($validUntil) === '') {
            throw new RuntimeException('The installation certificate does not include an expiry time.');
        }

        $expiry = CarbonImmutable::parse($validUntil);
        $graceHours = $allowGrace ? max(0, (int) config('runtime.certificate_grace_hours', 72)) : 0;

        if ($expiry->addHours($graceHours)->isPast()) {
            throw new RuntimeException('The installation certificate has expired.');
        }

        return $payload;
    }

    /**
     * Decode signed claims for cheap local binding checks. Callers must not
     * treat this as signature verification.
     *
     * @return array<string, mixed>
     */
    public function claims(string $certificate): array
    {
        $payload = json_decode($this->base64UrlDecode($certificate), true);

        if (! is_array($payload)) {
            throw new RuntimeException('The installation certificate payload is invalid.');
        }

        return $payload;
    }

    public function normalizeDomain(string $domain): string
    {
        $domain = strtolower(trim($domain));

        if ($domain === '') {
            return '';
        }

        if (! str_contains($domain, '://')) {
            $domain = 'https://'.$domain;
        }

        $host = (string) parse_url($domain, PHP_URL_HOST);

        return preg_replace('/^www\./', '', strtolower($host)) ?: strtolower($host);
    }

    public function trustFingerprint(): string
    {
        return hash('sha256', serialize([
            $this->trustedKeys(),
            (int) config('runtime.certificate_grace_hours', 72),
        ]));
    }

    /** @return array<string, string> */
    private function trustedKeys(): array
    {
        return [(string) config('runtime.authority_key_id', 'k1') => (string) config('runtime.authority_public_key')]
            + (array) config('runtime.authority_public_keys', []);
    }

    private function base64UrlDecode(string $value): string
    {
        $padding = strlen($value) % 4;

        if ($padding !== 0) {
            $value .= str_repeat('=', 4 - $padding);
        }

        $decoded = base64_decode(strtr($value, '-_', '+/'), true);

        if (! is_string($decoded)) {
            throw new RuntimeException('The installation certificate is malformed.');
        }

        return $decoded;
    }
}
