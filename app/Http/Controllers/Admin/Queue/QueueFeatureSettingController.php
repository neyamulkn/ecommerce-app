<?php

namespace App\Http\Controllers\Admin\Queue;

use App\Http\Controllers\Admin\Queue\Concerns\AuthorizesQueueAdmin;
use App\Http\Controllers\Controller;
use App\Http\Resources\Admin\Queue\QueueFeatureSettingResource;
use App\Models\InstalledPackage;
use App\Models\QueueFeatureSetting;
use App\Services\Packages\PackageStatusService;
use App\Services\Queue\QueueSettingsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QueueFeatureSettingController extends Controller
{
    use AuthorizesQueueAdmin;

    public function index(Request $request, QueueSettingsService $service): JsonResponse
    {
        $this->ensureQueueAdmin($request);
        $service->syncDiscoveredFeatures();

        $query = QueueFeatureSetting::query()
            ->where(function ($builder): void {
                $builder->whereNull('module_slug')
                    ->orWhereIn(
                        'module_slug',
                        app(PackageStatusService::class)->enabledSlugs(InstalledPackage::TYPE_MODULE)
                    );
            })
            ->latest();

        if ($request->filled('search')) {
            $search = trim((string) $request->query('search'));
            $query->where(fn ($builder) => $builder
                ->where('feature_key', 'like', "%{$search}%")
                ->orWhere('feature_name', 'like', "%{$search}%")
                ->orWhere('queue_name', 'like', "%{$search}%"));
        }

        if ($request->filled('priority')) {
            $query->where('priority', $request->query('priority'));
        }

        return response()->json([
            'success' => true,
            'data' => QueueFeatureSettingResource::collection($query->paginate((int) $request->query('per_page', 20))),
        ]);
    }

    public function discoveredJobs(Request $request, QueueSettingsService $service): JsonResponse
    {
        $this->ensureQueueAdmin($request);

        return response()->json([
            'success' => true,
            'data' => $service->discoverJobs(),
        ]);
    }
}
