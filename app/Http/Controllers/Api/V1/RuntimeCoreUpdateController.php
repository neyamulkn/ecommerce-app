<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\DisconnectRuntimeLicenseRequest;
use App\Models\SystemUpdate;
use App\Services\SystemUpdateService;
use App\Support\ApiResponse;
use App\Support\Runtime\AuthorityRejectedException;
use App\Support\Runtime\RuntimeCoreUpdate;
use App\Support\Runtime\RuntimeHeartbeat;
use App\Support\Runtime\RuntimeLicensedPackageUpdater;
use App\Support\Runtime\RuntimeLicenseManagement;
use App\Support\Runtime\RuntimeUpdateSummary;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

class RuntimeCoreUpdateController extends Controller
{
    public function summary(Request $request, RuntimeUpdateSummary $summary): JsonResponse
    {
        $this->ensureAdmin($request);
        $user = $request->user();

        try {
            return ApiResponse::success($summary->get(
                $request->getHost(),
                $user->hasPermission('settings'),
                $user->hasPermission('module-manager'),
            ));
        } catch (Throwable $exception) {
            report($exception);

            return ApiResponse::error('Update availability could not be checked right now.', 503);
        }
    }

    public function overview(Request $request, SystemUpdateService $updates, RuntimeLicenseManagement $license): JsonResponse
    {
        $this->ensureAdmin($request);
        $current = $updates->currentVersion();

        return response()->json([
            'status' => true,
            'current_version' => $current,
            'latest_version' => null,
            'license' => $license->overview($request->getHost()),
            'logs' => SystemUpdate::query()->latest()->paginate(max(1, min(50, $request->integer('per_page', 15))), ['*'], 'logs_page'),
        ])->header('Cache-Control', 'no-store, private');
    }

    public function check(Request $request, RuntimeCoreUpdate $runtime, RuntimeUpdateSummary $summary): JsonResponse
    {
        $this->ensureAdmin($request);

        try {
            $result = $runtime->checkAvailableUpdates($request->getHost());
            $summary->rememberCore($request->getHost(), $result);

            return response()->json($result);
        } catch (Throwable $exception) {
            return response()->json(['status' => false, 'message' => $exception->getMessage()], 422);
        }
    }

    public function auto(Request $request, RuntimeCoreUpdate $runtime, RuntimeLicensedPackageUpdater $packages, SystemUpdateService $updates): JsonResponse
    {
        $this->ensureAdmin($request);

        try {
            if ($runtime->check($request->getHost())['next_version'] !== null) {
                return response()->json($runtime->install($request->getHost(), $request->user(), $request));
            }

            $result = $packages->sync($request->getHost(), false);
            $updated = count($result['updated']);
            $failed = count($result['failed']);
            $message = $failed > 0
                ? "{$updated} component(s) updated; {$failed} failed. Review the update log."
                : ($updated > 0 ? "{$updated} component(s) updated successfully." : 'Everything is already up to date.');

            if ($updated > 0 || $failed > 0) {
                $version = $updates->currentVersion();
                SystemUpdate::query()->create([
                    'current_version' => $version,
                    'target_version' => $version,
                    'type' => 'auto',
                    'status' => $failed > 0 ? 'failed' : 'success',
                    'backup_status' => 'none',
                    'rollback_status' => 'none',
                    'message' => $message,
                    'metadata' => ['scope' => 'components', 'package_sync' => $result],
                ]);
            }

            return response()->json([
                'status' => $failed === 0,
                'partial_success' => $failed > 0,
                'message' => $message,
                'package_sync' => $result,
            ]);
        } catch (Throwable $exception) {
            return response()->json(['status' => false, 'message' => $exception->getMessage()], 422);
        }
    }

    public function syncLicense(Request $request, RuntimeLicenseManagement $license): JsonResponse
    {
        $this->ensureAdmin($request);
        $result = $license->sync($request->getHost());

        return match ($result) {
            RuntimeHeartbeat::RESULT_REFRESHED => response()->json([
                'success' => true,
                'message' => 'License and purchased access synced successfully.',
                'license' => $license->overview($request->getHost()),
            ]),
            RuntimeHeartbeat::RESULT_UNAVAILABLE => response()->json([
                'success' => false,
                'message' => 'The license service is temporarily unavailable. Please try again.',
            ], 503),
            default => response()->json([
                'success' => false,
                'message' => 'License sync could not complete. Check the license connection and try again.',
            ], 422),
        };
    }

    public function disconnectLicense(DisconnectRuntimeLicenseRequest $request, RuntimeLicenseManagement $license): JsonResponse
    {
        $this->ensureAdmin($request);

        try {
            $license->disconnect($request->getHost());
        } catch (AuthorityRejectedException $exception) {
            return response()->json(['success' => false, 'message' => $exception->getMessage()], 422);
        } catch (Throwable $exception) {
            report($exception);

            return response()->json([
                'success' => false,
                'message' => 'The license service could not confirm the release. This site remains connected; please try again.',
            ], 503);
        }

        return response()->json([
            'success' => true,
            'message' => 'License released from this domain. Your data and administrator account are unchanged.',
        ]);
    }

    private function ensureAdmin(Request $request): void
    {
        $user = $request->user();
        abort_unless($user && ($user->user_type === 'admin' || $user->isSuperAdmin() || $user->roles()->whereIn('slug', ['admin', 'super-admin'])->exists()), 403);
    }
}
