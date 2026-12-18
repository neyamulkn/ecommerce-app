<?php

namespace Modules\TaskManagement\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\SettingOption;
use App\Models\User;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\TaskManagement\Services\TaskManagementSettingsService;

class TaskManagementMetaController extends Controller
{
    public function __construct(
        private readonly TaskManagementSettingsService $settings,
    ) {}

    public function __invoke(Request $request): JsonResponse
    {
        $taskStatuses = $this->taskStatuses();
        $taskPriorities = $this->taskPriorities();

        return ApiResponse::success([
            'setting_options' => [
                'task_statuses' => $taskStatuses,
                'task_priorities' => $taskPriorities,
            ],
            'task_tags' => $this->taskTags(),
            'crm_settings' => [],
            'staff' => $request->boolean('include_staff', true) ? $this->staffOptions() : [],
            'static' => [
                'task_statuses' => collect($taskStatuses)->pluck('key')->all(),
                'priorities' => collect($taskPriorities)->pluck('key')->all(),
            ],
        ]);
    }

    private function staffOptions()
    {
        return User::query()
            ->select('id', 'name', 'email')
            ->where('user_type', 'admin')
            ->orderBy('name')
            ->get();
    }

    private function taskStatuses(): array
    {
        return $this->settings->taskStatuses(activeOnly: true)->toArray();
    }

    private function taskPriorities(): array
    {
        return $this->settings->priorities(activeOnly: true)->toArray();
    }

    private function taskTags()
    {
        return SettingOption::query()
            ->select('id', 'key', 'name', 'color', 'is_active', 'sort_order')
            ->forModule('task_management')
            ->forGroup('tags')
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get()
            ->map(fn (SettingOption $tag): array => [
                'id' => $tag->id,
                'key' => $tag->key,
                'slug' => $tag->key,
                'name' => $tag->name,
                'color' => $tag->color,
                'is_active' => $tag->is_active,
                'sort_order' => $tag->sort_order,
            ]);
    }
}
