<?php

namespace Modules\Conversations\Services;

use App\Models\SettingOption;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Conversations\Models\ConversationAutomation;
use Modules\Conversations\Models\ChannelContact;
use Modules\Conversations\Models\Conversation;

class LabelService
{
    private const MODULE = 'conversations';

    private const GROUP = 'labels';

    public function create(array $data, ?int $userId): SettingOption
    {
        $key = $this->keyFor($data['name']);
        $existing = $this->labelQuery()->withTrashed()->where('key', $key)->first();

        if ($existing && ! $existing->trashed()) {
            $this->throwDuplicateName();
        }

        if ($existing) {
            $existing->restore();
            $existing->update([
                'name' => $data['name'],
                'color' => $data['color'] ?? '#64748b',
                'is_active' => true,
                'updated_by' => $userId,
            ]);

            return $existing->refresh();
        }

        return SettingOption::create([
            'module' => self::MODULE,
            'group' => self::GROUP,
            'key' => $key,
            'name' => $data['name'],
            'color' => $data['color'] ?? '#64748b',
            'is_active' => true,
            'sort_order' => (int) $this->labelQuery()->max('sort_order') + 1,
            'created_by' => $userId,
        ]);
    }

    public function update(SettingOption $label, array $data, ?int $userId): SettingOption
    {
        $key = $this->keyFor($data['name']);
        $duplicate = $this->labelQuery()
            ->withTrashed()
            ->where('key', $key)
            ->where('id', '!=', $label->getKey())
            ->exists();

        if ($duplicate) {
            $this->throwDuplicateName();
        }

        return DB::transaction(function () use ($label, $data, $key, $userId): SettingOption {
            $oldName = $label->name;

            $label->update([
                'key' => $key,
                'name' => $data['name'],
                'color' => $data['color'] ?? '#64748b',
                'updated_by' => $userId,
            ]);

            if ($oldName !== $data['name']) {
                $this->renameReferences($oldName, $data['name']);
            }

            return $label->refresh();
        });
    }

    private function renameReferences(string $oldName, string $newName): void
    {
        foreach ([Conversation::class, ChannelContact::class] as $model) {
            $model::query()
                ->whereJsonContains('labels', $oldName)
                ->chunkById(200, function ($records) use ($oldName, $newName): void {
                    foreach ($records as $record) {
                        $labels = collect($record->labels ?? [])
                            ->map(fn (string $name): string => $name === $oldName ? $newName : $name)
                            ->filter()
                            ->unique()
                            ->values()
                            ->all();

                        $record->updateQuietly(['labels' => $labels]);
                    }
                });
        }

        ConversationAutomation::query()
            ->where('actions->label', $oldName)
            ->chunkById(200, function ($automations) use ($newName): void {
                foreach ($automations as $automation) {
                    $actions = $automation->actions ?? [];
                    $actions['label'] = $newName;
                    $automation->updateQuietly(['actions' => $actions]);
                }
            });
    }

    private function labelQuery(): Builder
    {
        return SettingOption::query()->forModule(self::MODULE)->forGroup(self::GROUP);
    }

    private function keyFor(string $name): string
    {
        $key = Str::slug($name, '_');

        if ($key === '') {
            $key = 'label_'.substr(hash('sha256', Str::lower($name)), 0, 16);
        }

        return $key;
    }

    private function throwDuplicateName(): never
    {
        throw ValidationException::withMessages([
            'name' => 'A label with this name already exists.',
        ]);
    }
}
