<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\Cache\ResetCacheDomainRequest;
use App\Services\CacheManagementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Throwable;

class CacheManagementController extends Controller
{
    public function status(Request $request): JsonResponse
    {
        abort_unless($request->user()?->isSuperAdmin(), 403, 'Only Super Admin can manage application caches.');

        return response()->json([
            'success' => true,
            'message' => 'Cache status retrieved successfully.',
            'data' => CacheManagementService::status(),
        ]);
    }

    public function reset(ResetCacheDomainRequest $request): JsonResponse
    {
        $domain = $request->validated('domain');

        try {
            $result = CacheManagementService::resetDomain($domain);

            Log::notice('Application cache reset from admin settings.', [
                'domain' => $domain,
                'user_id' => $request->user()?->id,
                'ip_address' => $request->ip(),
            ]);

            return response()->json([
                'success' => true,
                'message' => $result['message'],
                'data' => $result,
            ]);
        } catch (Throwable $exception) {
            report($exception);

            return response()->json([
                'success' => false,
                'message' => 'Cache reset could not be completed. Review the application log or server configuration.',
                'errors' => [],
            ], 500);
        }
    }
}
