<?php

namespace App\Support\Runtime;

use App\Services\SystemUpdateService;
use Illuminate\Support\Facades\Cache;

class RuntimeUpdateSummary
{
    private const CACHE_TTL_SECONDS = 24 * 60 * 60;

    public function __construct(
        private readonly RuntimeCoreUpdate $core,
        private readonly RuntimeLicensedPackageUpdater $packages,
        private readonly SystemUpdateService $updates,
        private readonly RuntimeState $state,
    ) {}

    public function get(string $domain, bool $includeCore, bool $includePackages): array
    {
        $counts = ['core' => 0, 'modules' => 0, 'addons' => 0, 'themes' => 0];
        $latestCoreVersion = null;

        if ($includeCore) {
            $current = ltrim($this->updates->currentVersion(), 'vV');
            $release = Cache::remember($this->coreCacheKey($domain), self::CACHE_TTL_SECONDS, fn (): array => $this->core->check($domain));
            $minimum = ltrim((string) ($release['min_required_version'] ?? ''), 'vV');
            $minimumPhp = ltrim((string) ($release['minimum_php_version'] ?? ''), 'vV');

            $counts['core'] = (int) (filled($release['next_version'] ?? null)
                && ($minimum === '' || version_compare($current, $minimum, '>='))
                && ($minimumPhp === '' || version_compare(PHP_VERSION, $minimumPhp, '>=')));
            if ($counts['core'] > 0) {
                $latestCoreVersion = ltrim((string) $release['next_version'], 'vV');
            }
        }

        if ($includePackages) {
            $packages = $this->packages->availableUpdates($domain, false);
            $counts['modules'] = $packages['modules'];
            $counts['addons'] = $packages['addons'];
            $counts['themes'] = $packages['themes'];
        }

        return [
            'total' => array_sum($counts),
            'counts' => $counts,
            'latest_core_version' => $latestCoreVersion,
            'themes_supported' => true,
        ];
    }

    public function rememberCore(string $domain, array $release): void
    {
        Cache::put($this->coreCacheKey($domain), $release, self::CACHE_TTL_SECONDS);
    }

    private function coreCacheKey(string $domain): string
    {
        $state = $this->state->read();

        return 'runtime:update-summary:core:'.hash('sha256', implode('|', [
            $domain, $this->updates->currentVersion(), (string) ($state['installation_id'] ?? ''),
            (string) ($state['signature'] ?? ''),
        ]));
    }
}
