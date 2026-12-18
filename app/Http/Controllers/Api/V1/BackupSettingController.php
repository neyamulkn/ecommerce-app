<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Backup\UpdateBackupSettingRequest;
use App\Models\BackupSetting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BackupSettingController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $this->ensurePermission($request);

        return response()->json([
            'success' => true,
            'data' => array_replace(BackupSetting::current()->toArray(), ['auto_backup_type' => 'database']),
        ]);
    }

    public function update(UpdateBackupSettingRequest $request): JsonResponse
    {
        $this->ensurePermission($request);

        $setting = BackupSetting::current();
        $setting->update(array_replace($request->validated(), ['auto_backup_type' => 'database']));

        return response()->json([
            'success' => true,
            'message' => 'Backup settings updated successfully.',
            'data' => $setting->refresh(),
        ]);
    }

    protected function ensurePermission(Request $request): void
    {
        $user = $request->user();

        abort_unless($user && ($user->isSuperAdmin() || $user->hasPermission('backup-settings')), 403, 'You do not have permission to manage backup settings.');
    }
}
