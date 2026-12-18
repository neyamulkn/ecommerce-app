<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\InstalledPackage;
use App\Services\Packages\PackageDiscoveryService;
use App\Services\Packages\PackageDemoDataService;
use App\Services\Packages\PackageLifecycleService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use RuntimeException;

class PackageManagerController extends Controller
{
    public function __construct(
        private readonly PackageDiscoveryService $discovery,
        private readonly PackageLifecycleService $lifecycle,
        private readonly PackageDemoDataService $demoData,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $packageType = $this->packageType($request);
        $key = $packageType === InstalledPackage::TYPE_ADDON ? 'addons' : 'modules';

        return ApiResponse::success([
            $key => collect($this->discovery->availablePackages())
                ->where('package_type', $packageType)
                ->values()
                ->all(),
            'current_app_version' => (string) site_settings('app_version', '1.0.0'),
        ]);
    }

    public function install(Request $request, string $slug): JsonResponse
    {
        $validated = $request->validate([
            'source_type' => ['nullable', 'in:local'],
            'include_demo_data' => ['sometimes', 'boolean'],
        ]);

        return $this->perform($request, $slug, function () use ($request, $slug, $validated) {
            $includeDemoData = $validated['include_demo_data'] ?? false;
            $firstInstall = $includeDemoData && ! InstalledPackage::query()
                ->where('package_type', $this->packageType($request))
                ->where('slug', $slug)
                ->whereNotNull('installed_at')
                ->exists();
            $package = $this->lifecycle->install($slug);

            if ($firstInstall) {
                $this->demoData->seed($this->packageType($request), $slug);
            }

            return $package;
        }, 'installed');
    }

    public function enable(Request $request, string $slug): JsonResponse
    {
        return $this->perform($request, $slug, fn () => $this->lifecycle->enable($slug), 'enabled');
    }

    public function disable(Request $request, string $slug): JsonResponse
    {
        return $this->perform($request, $slug, fn () => $this->lifecycle->disable($slug), 'disabled');
    }

    public function update(Request $request, string $slug): JsonResponse
    {
        $request->validate(['source_type' => ['nullable', 'in:local']]);

        return $this->perform($request, $slug, fn () => $this->lifecycle->update($slug), 'updated');
    }

    public function uninstall(Request $request, string $slug): JsonResponse
    {
        $validated = $request->validate(['delete_data' => ['sometimes', 'boolean']]);

        return $this->perform(
            $request,
            $slug,
            fn () => $this->lifecycle->uninstall($slug, (bool) ($validated['delete_data'] ?? false)),
            'uninstalled',
        );
    }

    public function settings(Request $request, string $slug): JsonResponse
    {
        try {
            $manifest = $this->manifestForRequest($request, $slug);
            $package = InstalledPackage::query()
                ->where('slug', $manifest['slug'])
                ->installed()
                ->first();
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 404);
        }

        if ($package === null) {
            return ApiResponse::error('Install this package before editing settings.', 422);
        }

        $defaults = is_array($manifest['settings'] ?? null) ? $manifest['settings'] : [];

        return ApiResponse::success([
            'module' => $this->packagePayload($package),
            'package' => $this->packagePayload($package),
            'defaults' => $defaults,
            'settings' => [...$defaults, ...(is_array($package->settings) ? $package->settings : [])],
        ]);
    }

    public function updateSettings(Request $request, string $slug): JsonResponse
    {
        $validated = $request->validate(['settings' => ['required', 'array']]);

        try {
            $manifest = $this->manifestForRequest($request, $slug);
            $package = InstalledPackage::query()
                ->where('slug', $manifest['slug'])
                ->installed()
                ->first();

            if ($package === null) {
                throw new RuntimeException('Install this package before editing settings.');
            }

            $package->update(['settings' => $this->sanitizeSettings($validated['settings'])]);
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success([
            'module' => $this->packagePayload($package),
            'package' => $this->packagePayload($package),
            'settings' => $package->refresh()->settings,
        ], 'Package settings saved.');
    }

    private function perform(Request $request, string $slug, callable $action, string $pastTense): JsonResponse
    {
        try {
            $manifest = $this->manifestForRequest($request, $slug);
            $package = $action();
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        $label = $manifest['package_type'] === InstalledPackage::TYPE_ADDON ? 'Addon' : 'Module';

        return ApiResponse::success(
            ['package' => $package, strtolower($label) => $package],
            $label.' '.$pastTense.' successfully.',
        );
    }

    private function manifestForRequest(Request $request, string $slug): array
    {
        $manifest = $this->discovery->manifest($slug);

        if ($manifest['package_type'] !== $this->packageType($request)) {
            throw new RuntimeException('Package type does not match this manager.');
        }

        return $manifest;
    }

    private function packageType(Request $request): string
    {
        $packageType = $request->is('api/v1/admin/addon-manager', 'api/v1/admin/addon-manager/*')
            ? InstalledPackage::TYPE_ADDON
            : InstalledPackage::TYPE_MODULE;

        if (! in_array($packageType, [InstalledPackage::TYPE_MODULE, InstalledPackage::TYPE_ADDON], true)) {
            throw new RuntimeException('Unsupported package type.');
        }

        return $packageType;
    }

    private function packagePayload(InstalledPackage $package): array
    {
        return [
            'slug' => $package->slug,
            'name' => $package->name,
            'status' => $package->status,
            'package_type' => $package->package_type,
        ];
    }

    private function sanitizeSettings(array $settings, int $depth = 0): array
    {
        if ($depth > 5) {
            throw new RuntimeException('Package settings are too deeply nested.');
        }

        $clean = [];

        foreach ($settings as $key => $value) {
            $key = trim((string) $key);

            if ($key === '' || strlen($key) > 100) {
                throw new RuntimeException('Package settings contain an invalid key.');
            }

            if (is_array($value)) {
                $clean[$key] = $this->sanitizeSettings($value, $depth + 1);
            } elseif (is_bool($value) || is_int($value) || is_float($value) || is_null($value)) {
                $clean[$key] = $value;
            } elseif (is_string($value) && strlen($value) <= 5000) {
                $clean[$key] = $value;
            } else {
                throw new RuntimeException('Package settings contain an unsupported value.');
            }
        }

        return $clean;
    }
}
