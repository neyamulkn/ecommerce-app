<?php

namespace Modules\TaskManagement\Services;

use App\Services\SettingOptionService;
use Illuminate\Database\Eloquent\Collection;

class TaskManagementSettingsService
{
    public function __construct(private readonly SettingOptionService $settingOptions) {}

    public function taskStatuses(bool $activeOnly = false): Collection
    {
        return $this->options('task_statuses', $activeOnly);
    }

    public function tags(bool $activeOnly = false): Collection
    {
        return $this->options('tags', $activeOnly);
    }

    public function priorities(bool $activeOnly = false): Collection
    {
        return $this->options('priorities', $activeOnly);
    }

    public function options(string $group, bool $activeOnly = false): Collection
    {
        return $this->settingOptions->group('task_management', $group, $activeOnly);
    }
}
