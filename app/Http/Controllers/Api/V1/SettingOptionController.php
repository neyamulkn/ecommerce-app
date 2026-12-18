<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\SettingOptionRequest;
use App\Models\SettingOption;
use App\Services\SettingOptionService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

class SettingOptionController extends Controller
{
    public function __construct(private readonly SettingOptionService $settingOptions) {}

    public function index(Request $request): JsonResponse
    {
        $module = trim((string) $request->query('module', ''));
        $groups = $this->groups($request);

        $this->authorizeModule($request, $module, 'view');

        return ApiResponse::success([
            'items' => $this->settingOptions->list($module, $groups, $request->boolean('active_only')),
        ]);
    }

    public function store(SettingOptionRequest $request): JsonResponse
    {
        $data = $request->validated();
        $this->authorizeModule($request, (string) $data['module'], 'edit');

        $option = $this->settingOptions->create(
            (string) $data['module'],
            (string) $data['group'],
            $data,
            $request->user()?->id
        );

        return ApiResponse::success($option, 'Setting option added.', 201);
    }

    public function update(SettingOptionRequest $request, SettingOption $option): JsonResponse
    {
        $this->authorizeModule($request, $option->module, 'edit');

        return ApiResponse::success(
            $this->settingOptions->update($option, $request->validated(), $request->user()?->id),
            'Setting option updated.'
        );
    }

    public function destroy(Request $request, SettingOption $option): JsonResponse
    {
        $this->authorizeModule($request, $option->module, 'edit');
        $this->ensureCanDelete($option);

        $option->delete();

        return ApiResponse::success(message: 'Setting option deleted.');
    }

    private function groups(Request $request): ?array
    {
        if (! $request->filled('groups')) {
            return null;
        }

        return collect(explode(',', (string) $request->query('groups')))
            ->map(fn (string $group): string => trim($group))
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    private function authorizeModule(Request $request, string $module, string $action): void
    {
        if ($module === '') {
            if ($action === 'view' && $request->user()) {
                return;
            }

            throw ValidationException::withMessages([
                'module' => 'The module field is required.',
            ]);
        }

        if ($module === 'global') {
            if ($action === 'view' && $request->user()) {
                return;
            }

            $permission = $action === 'edit' ? 'settings-edit' : 'settings';
            $editPermission = 'settings-edit';

            if (
                ! $request->user()?->hasPermission($permission)
                && ($action !== 'view' || ! $request->user()?->hasPermission($editPermission))
            ) {
                abort(403, 'You do not have permission to manage these settings.');
            }

            return;
        }

        $permissionPrefix = str_replace('_', '-', $module).'-settings';
        $permission = $action === 'edit' ? "{$permissionPrefix}-edit" : $permissionPrefix;
        $editPermission = "{$permissionPrefix}-edit";

        if (
            ! $request->user()?->hasPermission($permission)
            && ($action !== 'view' || ! $request->user()?->hasPermission($editPermission))
        ) {
            abort(403, 'You do not have permission to manage these settings.');
        }
    }

    private function ensureCanDelete(SettingOption $option): void
    {
        if ($option->is_system) {
            throw ValidationException::withMessages([
                'option' => 'System options can be renamed or recolored, but cannot be deleted.',
            ]);
        }

        if ($option->module === 'task_management' && $option->group === 'task_statuses' && Schema::hasTable('task_management_tasks')) {
            $used = DB::table('task_management_tasks')->where('status', $option->key)->exists();

            if ($used) {
                throw ValidationException::withMessages([
                    'option' => 'This status is already used by tasks. Deactivate it instead of deleting.',
                ]);
            }
        }

        if ($option->module === 'task_management' && $option->group === 'tags' && Schema::hasTable('task_management_task_tag')) {
            $used = DB::table('task_management_task_tag')->where('tag_id', $option->id)->exists();

            if ($used) {
                throw ValidationException::withMessages([
                    'option' => 'This tag is already used by tasks. Deactivate it instead of deleting.',
                ]);
            }
        }
    }
}
