<?php

namespace App\Support\Runtime;

use Throwable;

class RuntimeHeartbeat
{
    public const RESULT_NOT_DUE = 'not_due';

    public const RESULT_NOT_READY = 'not_ready';

    public const RESULT_NOT_CONFIGURED = 'not_configured';

    public const RESULT_BUSY = 'busy';

    public const RESULT_REFRESHED = 'refreshed';

    public const RESULT_REJECTED = 'rejected';

    public const RESULT_UNAVAILABLE = 'unavailable';

    public function __construct(
        private readonly RuntimeState $state,
        private readonly AuthorityClient $authority,
        private readonly RuntimeAccess $access,
        private readonly RuntimeEntitlementReconciler $entitlements,
    ) {}

    public function refreshIfDue(?string $domain = null, bool $force = false): string
    {
        $state = $this->state->read();

        if (($state['status'] ?? null) !== 'installed'
            || ($state['validation']['status'] ?? null) === 'disconnected') {
            return self::RESULT_NOT_READY;
        }

        if (trim((string) config('runtime.heartbeat_url')) === '') {
            return self::RESULT_NOT_CONFIGURED;
        }

        if (! $force && ! $this->isDue($state)) {
            return self::RESULT_NOT_DUE;
        }

        $lock = $this->acquireLock();

        if (! is_resource($lock)) {
            return self::RESULT_BUSY;
        }

        try {
            $state = $this->state->read();

            if (($state['status'] ?? null) !== 'installed'
                || ($state['validation']['status'] ?? null) === 'disconnected'
                || (! $force && ! $this->isDue($state))) {
                return self::RESULT_NOT_DUE;
            }

            // Enforce signed package expiries locally even if the authority is
            // temporarily unreachable. This runs only when the heartbeat is due.
            $this->entitlements->reconcile((array) ($state['packages'] ?? []));

            $domain = $this->resolveDomain($state, $domain);

            if ($domain === '') {
                return $this->recordUnavailable($state);
            }

            try {
                $result = $this->authority->heartbeat($state, $domain);
            } catch (AuthorityRejectedException) {
                return $this->recordRejected($state);
            } catch (Throwable) {
                return $this->recordUnavailable($state);
            }

            $certificate = (string) $result['certificate'];
            $signature = (string) $result['signature'];
            $payload = (array) $result['payload'];
            $now = time();
            $packages = array_values((array) ($payload['packages'] ?? []));
            $catalogChanged = (string) ($payload['catalog_revision'] ?? '')
                !== (string) ($state['package_catalog']['revision'] ?? '');

            $this->state->merge([
                'certificate' => $certificate,
                'signature' => $signature,
                'authority_reference' => $payload['activation_id'] ?? ($state['authority_reference'] ?? null),
                'entitlements' => array_values($payload['entitlements'] ?? ($state['entitlements'] ?? ['core'])),
                'packages' => $packages,
                'package_catalog' => $catalogChanged
                    ? array_replace((array) ($state['package_catalog'] ?? []), ['synced_at' => 0])
                    : (array) ($state['package_catalog'] ?? []),
                'validation' => $this->access->snapshot($payload, $certificate, $signature, $domain),
                'heartbeat' => [
                    'last_success_at' => $now,
                    'last_attempt_at' => $now,
                    'next_check_at' => $now + $this->intervalSeconds(),
                    'failed_attempts' => 0,
                    'last_result' => self::RESULT_REFRESHED,
                ],
            ]);

            $this->entitlements->reconcile($packages);

            return self::RESULT_REFRESHED;
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    private function isDue(array $state): bool
    {
        return (int) ($state['heartbeat']['next_check_at'] ?? 0) <= time();
    }

    private function resolveDomain(array $state, ?string $domain): string
    {
        return trim((string) ($domain ?: ($state['validation']['domain'] ?? '')));
    }

    private function acquireLock(): mixed
    {
        $path = storage_path('app/.runtime/heartbeat.lock');
        $directory = dirname($path);

        if (! is_dir($directory) && ! mkdir($directory, 0775, true) && ! is_dir($directory)) {
            return null;
        }

        $lock = fopen($path, 'c+');

        if ($lock === false || ! flock($lock, LOCK_EX | LOCK_NB)) {
            if (is_resource($lock)) {
                fclose($lock);
            }

            return null;
        }

        return $lock;
    }

    private function recordRejected(array $state): string
    {
        $now = time();

        $this->state->merge([
            'validation' => [
                'status' => 'invalid',
                'valid_until' => 0,
            ],
            'heartbeat' => array_replace((array) ($state['heartbeat'] ?? []), [
                'last_attempt_at' => $now,
                'next_check_at' => $now + 3600,
                'last_result' => self::RESULT_REJECTED,
            ]),
        ]);

        return self::RESULT_REJECTED;
    }

    private function recordUnavailable(array $state): string
    {
        $now = time();
        $failures = max(0, (int) ($state['heartbeat']['failed_attempts'] ?? 0)) + 1;
        $delays = [900, 3600, 21600];
        $delay = $delays[min($failures - 1, count($delays) - 1)];

        $this->state->merge([
            'heartbeat' => array_replace((array) ($state['heartbeat'] ?? []), [
                'last_attempt_at' => $now,
                'next_check_at' => $now + $delay,
                'failed_attempts' => $failures,
                'last_result' => self::RESULT_UNAVAILABLE,
            ]),
        ]);

        return self::RESULT_UNAVAILABLE;
    }

    private function intervalSeconds(): int
    {
        return max(1, (int) config('runtime.heartbeat_interval_hours', 12)) * 3600;
    }
}
