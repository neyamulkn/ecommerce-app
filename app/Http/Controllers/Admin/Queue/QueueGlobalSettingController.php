<?php

namespace App\Http\Controllers\Admin\Queue;

use App\Http\Controllers\Admin\Queue\Concerns\AuthorizesQueueAdmin;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\Queue\UpdateQueueGlobalSettingRequest;
use App\Services\Queue\QueueSettingsCacheService;
use App\Services\Queue\QueueSettingsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QueueGlobalSettingController extends Controller
{
    use AuthorizesQueueAdmin;

    public function show(Request $request, QueueSettingsService $service): JsonResponse
    {
        $this->ensureQueueAdmin($request);

        return response()->json(['success' => true, 'data' => $service->global()]);
    }

    public function update(UpdateQueueGlobalSettingRequest $request, QueueSettingsService $service): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Processing method updated. Managed queue workers were asked to restart safely.',
            'data' => $service->updateGlobal($request->validated(), ensureConnectionAvailable: true),
        ]);
    }

    public function clearCache(Request $request, QueueSettingsCacheService $cache): JsonResponse
    {
        $this->ensureQueueAdmin($request);
        $cache->clear();

        return response()->json(['success' => true, 'message' => 'Queue settings cache cleared.']);
    }
}
