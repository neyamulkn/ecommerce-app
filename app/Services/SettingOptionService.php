<?php

namespace App\Services;

use App\Models\SettingOption;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class SettingOptionService
{
    public function list(?string $module = null, ?array $groups = null, bool $activeOnly = false): Collection
    {
        $module = trim((string) $module);

        return SettingOption::query()
            ->when($module !== '', function ($query) use ($module): void {
                $modules = $module === 'global' ? ['global'] : ['global', $module];

                $query->whereIn('module', $modules)
                    ->orderByRaw("CASE WHEN module = 'global' THEN 0 ELSE 1 END");
            })
            ->when($groups !== null, fn ($query) => $query->whereIn('group', $groups))
            ->when($activeOnly, fn ($query) => $query->where('is_active', true))
            ->orderBy('module')
            ->orderBy('group')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();
    }

    public function group(string $module, string $group, bool $activeOnly = false): Collection
    {
        return $this->list($module, [$group], $activeOnly);
    }

    public function create(string $module, string $group, array $data, ?int $userId = null): SettingOption
    {
        $name = trim((string) $data['name']);

        return DB::transaction(function () use ($module, $group, $data, $userId, $name): SettingOption {
            $option = SettingOption::query()->create([
                'module' => $module,
                'group' => $group,
                'key' => isset($data['key']) && trim((string) $data['key']) !== ''
                    ? $this->keyFromName((string) $data['key'])
                    : $this->uniqueKey($module, $group, $name),
                'name' => $name,
                'color' => $data['color'] ?? '#64748b',
                'icon' => $data['icon'] ?? null,
                'is_default' => $data['is_default'] ?? false,
                'is_system' => $data['is_system'] ?? false,
                'is_active' => $data['is_active'] ?? true,
                'sort_order' => $data['sort_order'] ?? $this->nextSortOrder($module, $group),
                'metadata' => $data['metadata'] ?? null,
                'created_by' => $userId,
                'updated_by' => $userId,
            ]);

            $this->syncDefault($option, $userId);

            return $option->refresh();
        });
    }

    public function update(SettingOption $option, array $data, ?int $userId = null): SettingOption
    {
        $payload = [
            'name' => trim((string) $data['name']),
            'color' => $data['color'] ?? $option->color,
            'icon' => $data['icon'] ?? $option->icon,
            'is_default' => $data['is_default'] ?? $option->is_default,
            'sort_order' => $data['sort_order'] ?? $option->sort_order,
            'metadata' => $data['metadata'] ?? $option->metadata,
            'updated_by' => $userId,
        ];

        if (! $option->is_system) {
            $payload['group'] = $data['group'] ?? $option->group;
            $payload['is_active'] = $data['is_active'] ?? $option->is_active;
        }

        DB::transaction(function () use ($option, $payload, $userId): void {
            $option->update($payload);
            $this->syncDefault($option, $userId);
        });

        return $option->refresh();
    }

    public function firstOrCreate(string $module, string $group, string $name, ?string $color = null, ?int $userId = null): SettingOption
    {
        $key = $this->keyFromName($name);
        $option = SettingOption::withTrashed()->firstOrNew([
            'module' => $module,
            'group' => $group,
            'key' => $key,
        ]);

        $option->module = $module;
        $option->group = $group;
        $option->key = $key;
        $option->name = $option->exists ? $option->name : trim($name);
        $option->color = $color ?: ($option->color ?: '#64748b');
        $option->icon = $option->icon ?: null;
        $option->is_active = true;
        $option->updated_by = $userId;

        if (! $option->exists) {
            $option->created_by = $userId;
        }

        if ($option->trashed()) {
            $option->restore();
        }

        $option->save();

        return $option;
    }

    public function uniqueKey(string $module, string $group, string $name): string
    {
        $base = $this->keyFromName($name);
        $candidate = $base;
        $suffix = 2;

        while (SettingOption::withTrashed()->where('module', $module)->where('group', $group)->where('key', $candidate)->exists()) {
            $candidate = "{$base}_{$suffix}";
            $suffix++;
        }

        return $candidate;
    }

    public function nextSortOrder(string $module, string $group): int
    {
        return ((int) SettingOption::query()
            ->forModule($module)
            ->forGroup($group)
            ->max('sort_order')) + 1;
    }

    private function keyFromName(string $name): string
    {
        return Str::slug(trim($name), '_') ?: 'option';
    }

    public function syncDefault(SettingOption $option, ?int $userId = null): void
    {
        if (! $option->is_default) {
            return;
        }

        SettingOption::query()
            ->where('module', $option->module)
            ->where('group', $option->group)
            ->whereKeyNot($option->getKey())
            ->where('is_default', true)
            ->update([
                'is_default' => false,
                'updated_by' => $userId,
            ]);
    }
}
