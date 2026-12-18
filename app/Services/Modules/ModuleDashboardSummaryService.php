<?php

namespace App\Services\Modules;

use App\Contracts\DashboardSummaryProvider;
use App\Models\InstalledPackage;
use App\Models\User;
use App\Services\Packages\PackageStatusService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Throwable;

class ModuleDashboardSummaryService
{
    public function __construct(private readonly ModuleDiscoveryService $modules) {}

    public function summaries(User $user, bool $refresh = false): array
    {
        $cacheKey = "admin-dashboard:module-summaries:v1:user:{$user->id}";

        if ($refresh) {
            Cache::forget($cacheKey);
        }

        return Cache::remember($cacheKey, now()->addMinutes(2), function () use ($user): array {
            return InstalledPackage::query()
                ->modules()
                ->whereIn('slug', app(PackageStatusService::class)->enabledSlugs(InstalledPackage::TYPE_MODULE))
                ->orderBy('name')
                ->get(['slug', 'name'])
                ->map(fn (InstalledPackage $module): ?array => $this->summary($module, $user))
                ->filter()
                ->sortByDesc(fn (array $summary): int => (collect($summary['metrics'])
                    ->where('attention', true)
                    ->sum('value') * 100000) + (int) data_get($summary, 'primary.value', 0))
                ->values()
                ->all();
        });
    }

    private function summary(InstalledPackage $module, User $user): ?array
    {
        $configPath = $this->modules->modulePath($module->slug)
            .DIRECTORY_SEPARATOR.'Config'.DIRECTORY_SEPARATOR.'dashboard.php';

        if (! File::isFile($configPath)) {
            return null;
        }

        try {
            $config = require $configPath;

            if (! is_array($config)) {
                return null;
            }

            $permission = $config['permission'] ?? null;

            if (empty($config['provider'])
                || ($permission && ! $user->isSuperAdmin() && ! $user->hasPermission($permission))) {
                return null;
            }

            $provider = app($config['provider']);

            if (! $provider instanceof DashboardSummaryProvider) {
                return null;
            }

            $summary = $provider->dashboardSummary($user);

            return [
                'key' => $module->slug,
                'label' => $config['label'] ?? $module->name,
                'route' => $config['route'] ?? null,
                'primary' => $summary['primary'] ?? null,
                'metrics' => array_slice((array) ($summary['metrics'] ?? []), 0, 3),
            ];
        } catch (Throwable $exception) {
            report($exception);

            return null;
        }
    }
}
