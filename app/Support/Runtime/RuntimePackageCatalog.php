<?php

namespace App\Support\Runtime;

use RuntimeException;
use Throwable;

class RuntimePackageCatalog
{
    private const CACHE_TTL_SECONDS = 24 * 60 * 60;

    private const FAILURE_RETRY_SECONDS = 60;

    public function __construct(
        private readonly RuntimeState $state,
        private readonly AuthorityClient $authority,
    ) {}

    /**
     * @return array{revision: string, modules: array<int, array<string, mixed>>, addons: array<int, array<string, mixed>>, themes: array<int, array<string, mixed>>, install_theme: string, cached: bool}
     */
    public function get(string $domain, bool $force = false): array
    {
        $state = $this->state->read();
        $cached = is_array($state['package_catalog'] ?? null) ? $state['package_catalog'] : [];

        if (! $force && ($this->isFresh($cached) || $this->isRetryDelayed($cached))) {
            return $this->result($cached, true);
        }

        try {
            $catalog = $this->authority->moduleCatalog($state, $domain);
            $catalog['synced_at'] = time();
            $this->state->merge(['package_catalog' => $catalog]);

            return $this->result($catalog, false);
        } catch (AuthorityRejectedException $exception) {
            throw $exception;
        } catch (Throwable $exception) {
            if (! $force && $cached !== []) {
                $cached['retry_after'] = time() + self::FAILURE_RETRY_SECONDS;
                $this->state->merge(['package_catalog' => $cached]);

                return $this->result($cached, true);
            }

            throw new RuntimeException('The central package catalog is temporarily unavailable.', 0, $exception);
        }
    }

    /**
     * @return array{claimed: bool, already_entitled: bool, slug: string, type: string}
     */
    public function claimFree(string $domain, string $slug): array
    {
        $claim = $this->authority->claimFreePackage($this->state->read(), $domain, $slug);
        $this->state->merge(['package_catalog' => null]);

        return $claim;
    }

    private function isFresh(array $catalog): bool
    {
        return is_array($catalog['modules'] ?? null)
            && is_array($catalog['addons'] ?? null)
            && is_array($catalog['themes'] ?? null)
            && (int) ($catalog['synced_at'] ?? 0) > time() - self::CACHE_TTL_SECONDS;
    }

    private function isRetryDelayed(array $catalog): bool
    {
        return (int) ($catalog['synced_at'] ?? 0) > 0
            && (int) ($catalog['retry_after'] ?? 0) > time();
    }

    /**
     * @return array{revision: string, modules: array<int, array<string, mixed>>, addons: array<int, array<string, mixed>>, themes: array<int, array<string, mixed>>, install_theme: string, cached: bool}
     */
    private function result(array $catalog, bool $cached): array
    {
        return [
            'revision' => (string) ($catalog['revision'] ?? ''),
            'modules' => array_values((array) ($catalog['modules'] ?? [])),
            'addons' => array_values((array) ($catalog['addons'] ?? [])),
            'themes' => array_values((array) ($catalog['themes'] ?? [])),
            // The theme the license activates on the first install ('' keeps the default theme).
            'install_theme' => (string) ($catalog['install_theme'] ?? ''),
            'cached' => $cached,
        ];
    }
}
