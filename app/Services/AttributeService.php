<?php

namespace App\Services;

use App\Models\Attribute;
use App\Models\AttributeOption;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class AttributeService
{
    public function listFlat(string $moduleKey, ?bool $isFeature = null, bool $includeOptions = false, array $filters = []): Collection
    {
        return Attribute::query()
            ->where('module_key', $moduleKey)
            ->when($isFeature !== null, fn ($query) => $query->where('is_feature', $isFeature))
            ->when($filters['search'] ?? null, function ($query, string $search) {
                return $query->where(function ($query) use ($search) {
                    $query->where('name', 'like', "%{$search}%")
                        ->orWhere('slug', 'like', "%{$search}%")
                        ->orWhere('type', 'like', "%{$search}%");
                });
            })
            ->when(array_key_exists('status', $filters) && $filters['status'] !== null, fn ($query) => $query->where('status', $filters['status']))
            ->withCount('options')
            ->when($includeOptions, fn ($query) => $query->with('options'))
            ->orderBy('group_name')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();
    }

    public function create(array $data): Attribute
    {
        return DB::transaction(function () use ($data): Attribute {
            $options = $data['options'] ?? [];
            unset($data['options']);

            $data['slug'] = $this->uniqueSlug($data['module_key'], $data['name']);

            $attribute = Attribute::create($data);

            if ($attribute->needsOptions()) {
                foreach ($options as $sortOrder => $label) {
                    $label = trim($label);

                    if ($label === '') {
                        continue;
                    }

                    $attribute->options()->create([
                        'label'      => $label,
                        'value'      => $this->optionValue($label, $sortOrder),
                        'status'     => true,
                        'sort_order' => $sortOrder,
                    ]);
                }
            }

            return $attribute->loadCount('options')->load('options');
        });
    }

    public function update(Attribute $attribute, array $data): Attribute
    {
        $moduleKey = $data['module_key'] ?? $attribute->module_key;

        if ($attribute->name !== $data['name'] || $attribute->module_key !== $moduleKey) {
            $data['slug'] = $this->uniqueSlug($moduleKey, $data['name'], $attribute->id);
        }

        $attribute->update($data);

        return $attribute->fresh()->loadCount('options')->load('options');
    }

    public function delete(Attribute $attribute): void
    {
        DB::transaction(function () use ($attribute): void {
            $attribute->attributables()->delete();
            $attribute->options()->delete();
            $attribute->delete();
        });
    }

    public function createOption(Attribute $attribute, array $data): AttributeOption
    {
        return $attribute->options()->create($data);
    }

    public function updateOption(AttributeOption $option, array $data): AttributeOption
    {
        $option->update($data);

        return $option->fresh();
    }

    public function deleteOption(AttributeOption $option): void
    {
        DB::transaction(function () use ($option): void {
            $option->attribute
                ->attributables()
                ->where('attribute_option_id', $option->id)
                ->delete();

            $option->delete();
        });
    }

    private function uniqueSlug(string $moduleKey, string $name, ?int $ignoreId = null): string
    {
        $base    = Str::slug($name) ?: Str::random(8);
        $slug    = $base;
        $counter = 2;

        while (
            Attribute::query()
                ->where('module_key', $moduleKey)
                ->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))
                ->where('slug', $slug)
                ->withTrashed()
                ->exists()
        ) {
            $slug = "{$base}-{$counter}";
            $counter++;
        }

        return $slug;
    }

    private function optionValue(string $label, int $fallback): string
    {
        return Str::slug($label) ?: 'option-'.($fallback + 1);
    }
}
