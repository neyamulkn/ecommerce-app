<?php

namespace App\Services\Builder;

class BuilderStructureSynchronizer
{
    /**
     * Copy builder structure while preserving locale-specific content.
     */
    public function sections(array $sourceSections, array $targetSections): array
    {
        $targetsByKey = collect($targetSections)
            ->filter(fn ($section): bool => is_array($section))
            ->mapWithKeys(function (array $section, int $index): array {
                return [
                    $this->nodeKey($section, 'section', $index) => $section,
                ];
            });

        return collect($sourceSections)
            ->filter(fn ($section): bool => is_array($section))
            ->values()
            ->map(function (array $source, int $index) use ($targetsByKey, $targetSections): array {
                $target = $targetsByKey->get(
                    $this->nodeKey($source, 'section', $index),
                    $targetSections[$index] ?? []
                );

                return $this->section($source, is_array($target) ? $target : []);
            })
            ->all();
    }

    public function section(array $source, array $target = []): array
    {
        $synced = $source;

        if (is_array($source['content'] ?? null)) {
            $sourceContent = $source['content'];
            $targetContent = is_array($target['content'] ?? null)
                ? $target['content']
                : [];

            $synced['content'] = $this->content($sourceContent, $targetContent);
        }

        if (is_array($source['layout'] ?? null)) {
            $synced['layout'] = $source['layout'];
        }

        if (is_array($source['columns'] ?? null)) {
            $targetColumns = is_array($target['columns'] ?? null)
                ? $target['columns']
                : [];
            $synced['columns'] = $this->columns($source['columns'], $targetColumns);
        }

        return $synced;
    }

    private function content(array $source, array $target): array
    {
        if (! is_array($source['columns'] ?? null)) {
            return $target !== [] ? $target : $source;
        }

        $synced = $target;
        if (is_array($source['layout'] ?? null)) {
            $synced['layout'] = $source['layout'];
        }

        $targetColumns = is_array($target['columns'] ?? null)
            ? $target['columns']
            : [];
        $synced['columns'] = $this->columns($source['columns'], $targetColumns);

        return $synced;
    }

    private function columns(array $sourceColumns, array $targetColumns): array
    {
        $targetsByKey = collect($targetColumns)
            ->filter(fn ($column): bool => is_array($column))
            ->mapWithKeys(fn (array $column, int $index): array => [
                $this->nodeKey($column, 'column', $index) => $column,
            ]);

        return collect($sourceColumns)
            ->filter(fn ($column): bool => is_array($column))
            ->values()
            ->map(function (array $source, int $index) use ($targetsByKey, $targetColumns): array {
                $target = $targetsByKey->get(
                    $this->nodeKey($source, 'column', $index),
                    $targetColumns[$index] ?? []
                );
                $target = is_array($target) ? $target : [];

                return [
                    ...$source,
                    'widgets' => $this->widgets(
                        is_array($source['widgets'] ?? null) ? $source['widgets'] : [],
                        is_array($target['widgets'] ?? null) ? $target['widgets'] : []
                    ),
                ];
            })
            ->all();
    }

    private function widgets(array $sourceWidgets, array $targetWidgets): array
    {
        $targetsByKey = collect($targetWidgets)
            ->filter(fn ($widget): bool => is_array($widget))
            ->mapWithKeys(fn (array $widget, int $index): array => [
                $this->nodeKey($widget, 'widget', $index) => $widget,
            ]);

        return collect($sourceWidgets)
            ->filter(fn ($widget): bool => is_array($widget))
            ->values()
            ->map(function (array $source, int $index) use ($targetsByKey, $targetWidgets): array {
                $target = $targetsByKey->get(
                    $this->nodeKey($source, 'widget', $index),
                    $targetWidgets[$index] ?? []
                );
                $target = is_array($target) ? $target : [];

                return [
                    ...$source,
                    'content' => is_array($target['content'] ?? null)
                        ? $target['content']
                        : (is_array($source['content'] ?? null) ? $source['content'] : []),
                ];
            })
            ->all();
    }

    private function nodeKey(array $node, string $prefix, int $index): string
    {
        $key = $node['_builder']['section_key'] ?? null;

        if ($prefix === 'section' && ! $key) {
            $columns = is_array($node['columns'] ?? null)
                ? $node['columns']
                : ($node['content']['columns'] ?? []);
            $key = is_array($columns) ? ($columns[0]['id'] ?? null) : null;
        }

        $key ??= $node['id'] ?? null;

        return is_string($key) && $key !== ''
            ? $key
            : "{$prefix}:{$index}";
    }
}
