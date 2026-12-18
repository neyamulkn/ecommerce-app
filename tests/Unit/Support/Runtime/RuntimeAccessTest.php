<?php

namespace Tests\Unit\Support\Runtime;

use App\Support\Runtime\CertificateVerifier;
use App\Support\Runtime\RuntimeAccess;
use RuntimeException;
use Tests\TestCase;

class RuntimeAccessTest extends TestCase
{
    public function test_key_change_invalidates_the_cached_validation(): void
    {
        $claims = $this->activeClaims();
        $certificate = $this->certificate($claims);
        $access = new RuntimeAccess(new CertificateVerifier);
        $state = [
            'installation_id' => 'installation-one',
            'certificate' => $certificate,
            'signature' => 'signature',
            'validation' => $access->snapshot($claims, $certificate, 'signature', 'licensed.example.com'),
        ];
        $this->assertTrue($access->isUsable($state, 'licensed.example.com'));

        config()->set('runtime.authority_public_keys', ['k2' => 'new-public-key']);

        $this->assertFalse($access->isUsable($state, 'licensed.example.com'));
    }

    public function test_predeployed_key_verifies_new_certificates_without_losing_old_ones(): void
    {
        $old = $this->keyPair();
        $new = $this->keyPair();
        config()->set('runtime.authority_key_id', 'k1');
        config()->set('runtime.authority_public_key', $old['public']);
        config()->set('runtime.authority_public_keys', ['k2' => $new['public']]);

        foreach (['k1' => $old, 'k2' => $new] as $kid => $pair) {
            $signed = $this->signed([...$this->activeClaims(), 'kid' => $kid], $pair['private']);
            $this->assertSame($kid, $this->verifySigned($signed)['kid']);
        }

        $legacy = $this->signed($this->activeClaims(), $old['private']);
        $this->assertSame('active', $this->verifySigned($legacy)['status']);
    }

    public function test_removed_key_is_not_accepted(): void
    {
        $old = $this->keyPair();
        $signed = $this->signed([...$this->activeClaims(), 'kid' => 'retired'], $old['private']);
        config()->set('runtime.authority_public_keys', []);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('signing key is not trusted');
        $this->verifySigned($signed);
    }

    public function test_key_id_cannot_be_changed_without_resigning(): void
    {
        $pair = $this->keyPair();
        config()->set('runtime.authority_key_id', 'k1');
        config()->set('runtime.authority_public_key', $pair['public']);
        config()->set('runtime.authority_public_keys', ['k2' => $pair['public']]);
        $claims = [...$this->activeClaims(), 'kid' => 'k1'];
        $signed = $this->signed($claims, $pair['private']);
        $signed['certificate'] = $this->certificate([...$claims, 'kid' => 'k2']);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('could not be verified');
        $this->verifySigned($signed);
    }

    private function activeClaims(): array
    {
        return [
            'status' => 'active',
            'product_slug' => (string) config('runtime.product_slug'),
            'installation_id' => 'installation-one',
            'domain' => 'licensed.example.com',
            'valid_until' => now()->addDay()->toIso8601String(),
        ];
    }

    private function keyPair(): array
    {
        $key = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);

        // PHP on Windows without an openssl.cnf cannot create keys; the signing itself is covered where it can.
        if ($key === false) {
            $this->markTestSkipped('OpenSSL cannot generate keys here (openssl.cnf missing).');
        }

        openssl_pkey_export($key, $private);

        return ['private' => $private, 'public' => base64_encode(openssl_pkey_get_details($key)['key'])];
    }

    private function signed(array $claims, string $private): array
    {
        $certificate = $this->certificate($claims);
        openssl_sign($certificate, $signature, $private, OPENSSL_ALGO_SHA256);

        return ['certificate' => $certificate, 'signature' => base64_encode($signature)];
    }

    private function verifySigned(array $signed): array
    {
        return (new CertificateVerifier)->verify($signed['certificate'], $signed['signature'], 'licensed.example.com', 'installation-one');
    }

    public function test_changing_only_the_cached_state_domain_cannot_unlock_another_domain(): void
    {
        $claims = [
            'status' => 'active',
            'product_slug' => (string) config('runtime.product_slug'),
            'installation_id' => 'installation-one',
            'domain' => 'licensed.example.com',
            'valid_until' => now()->addDay()->toIso8601String(),
        ];
        $certificate = $this->certificate($claims);
        $signature = 'signed-by-authority';
        $access = new RuntimeAccess(new CertificateVerifier);
        $state = [
            'installation_id' => 'installation-one',
            'certificate' => $certificate,
            'signature' => $signature,
            'validation' => $access->snapshot(
                $claims,
                $certificate,
                $signature,
                'licensed.example.com',
            ),
        ];

        $this->assertTrue($access->isUsable($state, 'licensed.example.com'));

        $state['validation']['domain'] = 'copied.example.com';

        $this->assertFalse($access->isUsable($state, 'copied.example.com'));
    }

    public function test_cached_state_cannot_be_reused_with_another_installation_id(): void
    {
        $claims = [
            'status' => 'active',
            'product_slug' => (string) config('runtime.product_slug'),
            'installation_id' => 'installation-one',
            'domain' => 'licensed.example.com',
            'valid_until' => now()->addDay()->toIso8601String(),
        ];
        $certificate = $this->certificate($claims);
        $signature = 'signed-by-authority';
        $access = new RuntimeAccess(new CertificateVerifier);
        $state = [
            'installation_id' => 'installation-two',
            'certificate' => $certificate,
            'signature' => $signature,
            'validation' => $access->snapshot(
                $claims,
                $certificate,
                $signature,
                'licensed.example.com',
            ),
        ];

        $this->assertFalse($access->isUsable($state, 'licensed.example.com'));
    }

    /**
     * @param  array<string, mixed>  $claims
     */
    private function certificate(array $claims): string
    {
        return rtrim(strtr(base64_encode(json_encode($claims, JSON_THROW_ON_ERROR)), '+/', '-_'), '=');
    }
}
