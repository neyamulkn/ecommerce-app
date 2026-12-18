<?php

namespace App\Services;

use RuntimeException;

class WhatsAppTemplateParameterService
{
    public const NAMED = 'named';

    public const POSITIONAL = 'positional';

    public function normalizeFormat(?string $format, string $body = ''): string
    {
        $format = strtolower(trim((string) $format));

        if (in_array($format, [self::NAMED, self::POSITIONAL], true)) {
            return $format;
        }

        return preg_match('/\{\{[a-z][a-z0-9_]*\}\}/', $body)
            ? self::NAMED
            : self::POSITIONAL;
    }

    public function variableKeys(string $body, string $format): array
    {
        $format = $this->normalizeFormat($format, $body);
        $pattern = $format === self::NAMED
            ? '/\{\{([a-z][a-z0-9_]*)\}\}/'
            : '/\{\{([1-9][0-9]*)\}\}/';

        preg_match_all($pattern, $body, $matches);
        $keys = array_values(array_unique($matches[1] ?? []));

        if ($format === self::POSITIONAL) {
            $keys = array_map('intval', $keys);
            sort($keys);

            if ($keys !== ($keys === [] ? [] : range(1, count($keys)))) {
                throw new RuntimeException(
                    'Positional variables must be sequential, starting with {{1}}.'
                );
            }
        }

        preg_match_all('/\{\{([^{}]+)\}\}/', $body, $allPlaceholders);
        if (count(array_unique($allPlaceholders[1] ?? [])) !== count($keys)) {
            throw new RuntimeException(
                $format === self::NAMED
                    ? 'Named variables may only use lowercase letters, numbers, and underscores.'
                    : 'This template must only use numeric variables such as {{1}} and {{2}}.'
            );
        }

        return $keys;
    }

    public function bodyComponent(
        string $body,
        array $examples,
        string $format,
    ): array {
        $format = $this->normalizeFormat($format, $body);
        $keys = $this->variableKeys($body, $format);
        $component = ['type' => 'BODY', 'text' => $body];

        if ($keys === []) {
            return $component;
        }

        $this->assertValues($keys, $examples, $format, 'sample value');

        if ($format === self::NAMED) {
            $component['example'] = [
                'body_text_named_params' => array_map(
                    fn (string $key): array => [
                        'param_name' => $key,
                        'example' => (string) $examples[$key],
                    ],
                    $keys,
                ),
            ];

            return $component;
        }

        $component['example'] = [
            'body_text' => [[
                ...array_map(
                    fn (int $key): string => (string) $examples[$key - 1],
                    $keys,
                ),
            ]],
        ];

        return $component;
    }

    public function render(
        string $body,
        array $values,
        string $format,
    ): string {
        $format = $this->normalizeFormat($format, $body);
        $keys = $this->variableKeys($body, $format);
        $this->assertValues($keys, $values, $format, 'value');

        return preg_replace_callback(
            $format === self::NAMED
                ? '/\{\{([a-z][a-z0-9_]*)\}\}/'
                : '/\{\{([1-9][0-9]*)\}\}/',
            function (array $match) use ($values, $format): string {
                $key = $format === self::NAMED
                    ? $match[1]
                    : ((int) $match[1]) - 1;

                return (string) $values[$key];
            },
            $body,
        );
    }

    public function sendParameters(
        string $body,
        array $values,
        string $format,
    ): array {
        $format = $this->normalizeFormat($format, $body);
        $keys = $this->variableKeys($body, $format);
        $this->assertValues($keys, $values, $format, 'value');

        return array_map(
            function (string|int $key) use ($values, $format): array {
                $valueKey = $format === self::NAMED ? $key : $key - 1;
                $parameter = [
                    'type' => 'text',
                    'text' => (string) $values[$valueKey],
                ];

                if ($format === self::NAMED) {
                    $parameter['parameter_name'] = $key;
                }

                return $parameter;
            },
            $keys,
        );
    }

    public function examplesFromComponents(
        array $components,
        string $body,
        string $format,
    ): array {
        $format = $this->normalizeFormat($format, $body);
        $bodyComponent = collect($components)->first(
            fn (mixed $component): bool => is_array($component)
                && strtoupper((string) ($component['type'] ?? '')) === 'BODY'
        );

        if (! is_array($bodyComponent)) {
            return [];
        }

        if ($format === self::NAMED) {
            return collect(data_get($bodyComponent, 'example.body_text_named_params', []))
                ->filter(fn (mixed $item): bool => is_array($item) && filled($item['param_name'] ?? null))
                ->mapWithKeys(fn (array $item): array => [
                    (string) $item['param_name'] => (string) ($item['example'] ?? ''),
                ])
                ->all();
        }

        return array_values((array) data_get($bodyComponent, 'example.body_text.0', []));
    }

    private function assertValues(
        array $keys,
        array $values,
        string $format,
        string $label,
    ): void {
        if ($keys === []) {
            return;
        }

        if ($format === self::NAMED) {
            $missing = array_values(array_filter(
                $keys,
                fn (string $key): bool => ! array_key_exists($key, $values)
                    || ! filled($values[$key])
            ));

            if ($missing !== []) {
                throw new RuntimeException(
                    'Provide a '.$label.' for: '.implode(', ', $missing).'.'
                );
            }

            return;
        }

        if (! array_is_list($values)
            || count($values) !== count($keys)
            || count(array_filter($values, fn (mixed $value): bool => filled($value))) !== count($keys)) {
            throw new RuntimeException(
                'Provide one '.$label.' for every positional template variable.'
            );
        }
    }
}
