<?php

namespace App\Services\Theme;

class ThemeStyleService
{
    private const RADIUS = [
        'soft' => '0.625rem',
        'balanced' => '0.375rem',
        'sharp' => '0.125rem',
    ];

    public function __construct(private readonly ThemeRegistryService $themes) {}

    /**
     * Build CSS variable overrides from the saved theme settings.
     *
     * Only values that were saved are emitted, so an untouched site keeps its stylesheet defaults.
     * The selector is more specific than a theme's own :root so it wins whichever stylesheet loads last. A theme that
     * declares its variables on its own classes (theme.json "style_scopes") gets those classes too, or its own value
     * would win over the root's on everything inside them.
     * Besides the core variables, the active theme maps the settings to its own variables (theme.json).
     */
    public function css(array $settings): string
    {
        $defaults = $this->themes->styleDefaults(ActiveTheme::key());
        // A value equal to the theme's own default changes nothing: the theme's stylesheet already has it.
        $settings = array_filter(
            $settings,
            fn (mixed $value, string $key): bool => strcasecmp((string) $value, (string) ($defaults[$key] ?? '')) !== 0,
            ARRAY_FILTER_USE_BOTH
        );
        $variables = [
            ...$this->coreVariables($settings, $this->hex($defaults['primary_color'] ?? null)),
            ...$this->themeVariables($settings),
        ];

        if ($variables === []) {
            return '';
        }

        $declarations = collect($variables)
            ->map(fn (string $value, string $name): string => "{$name}:{$value};")
            ->implode('');
        $selectors = collect($this->themes->styleScopes(ActiveTheme::key()))
            ->filter(fn (mixed $scope): bool => preg_match('/^\.[a-z0-9_-]+$/i', (string) $scope) === 1)
            ->map(fn (string $scope): string => "html {$scope}")
            ->prepend('html:root')
            ->implode(',');

        return "{$selectors}{{$declarations}}";
    }

    /** @return array<string, string> */
    private function coreVariables(array $settings, ?string $defaultPrimary = null): array
    {
        $variables = [];

        foreach ([
            'primary_color' => ['--primary', '--primary-foreground', '--ring', '--theme-primary'],
            'secondary_color' => ['--secondary', '--secondary-foreground', null, '--theme-secondary'],
            'accent_color' => ['--accent', '--accent-foreground', null, '--theme-accent'],
        ] as $key => [$background, $foreground, $ring, $themeToken]) {
            $color = $this->hex($settings[$key] ?? null);

            if (! $color) {
                continue;
            }

            $variables[$background] = $color;
            $variables[$foreground] = $this->contrastColor($color);
            $variables[$themeToken] = $color;

            if ($ring) {
                $variables[$ring] = $color;
            }
        }

        if ($primary = $this->hex($settings['primary_color'] ?? null)) {
            $variables = [...$variables, ...$this->primaryShades($primary), ...$this->buttonVariables($settings, $primary)];
        } else {
            // Primary is the theme's own: only the button colors the admin set differ from it.
            $variables = [...$variables, ...$this->buttonOverrides($settings, $defaultPrimary)];
        }

        if ($background = $this->hex($settings['background_color'] ?? null)) {
            $variables['--background'] = $background;
            $variables['--card'] = $background;
            $variables['--popover'] = $background;
            $variables['--theme-surface'] = $background;
            $variables['--brand-background'] = $background;
        }

        if ($text = $this->hex($settings['text_color'] ?? null)) {
            $variables['--foreground'] = $text;
            $variables['--card-foreground'] = $text;
            $variables['--popover-foreground'] = $text;
            $variables['--theme-text'] = $text;
            $variables['--brand-text'] = $text;
        }

        if ($radius = self::RADIUS[$settings['corner_style'] ?? ''] ?? null) {
            $variables['--radius'] = $radius;
            $variables['--button-radius'] = $radius;
        }

        return $variables;
    }

    /**
     * Tailwind's blue is the brand color across pages built with it (the customer account, module defaults), so its
     * tokens follow Primary instead of every page changing its classes.
     *
     * @return array<string, string>
     */
    private function primaryShades(string $primary): array
    {
        return [
            '--on-primary-color' => $this->contrastColor($primary),
            // For parts of a theme that redeclare its colors on their own wrappers (var(--brand-primary, default)).
            '--brand-primary' => $primary,
            '--brand-primary-opc' => $this->rgbTriplet($primary),
            '--brand-on-primary' => $this->contrastColor($primary),
            '--color-blue-50' => "color-mix(in srgb,{$primary} 7%,#fff)",
            '--color-blue-100' => "color-mix(in srgb,{$primary} 15%,#fff)",
            '--color-blue-200' => "color-mix(in srgb,{$primary} 25%,#fff)",
            '--color-blue-300' => "color-mix(in srgb,{$primary} 45%,#fff)",
            '--color-blue-500' => $primary,
            '--color-blue-600' => $primary,
            '--color-blue-700' => "color-mix(in srgb,{$primary} 85%,#000)",
        ];
    }

    /**
     * Main and outline buttons: the optional overrides, otherwise from Primary, with text chosen to stay readable.
     *
     * @return array<string, string>
     */
    private function buttonVariables(array $settings, string $primary): array
    {
        $background = $this->hex($settings['button_background_color'] ?? null) ?? $primary;

        return [
            '--button-bg' => $background,
            '--button-text' => $this->hex($settings['button_text_color'] ?? null) ?? $this->contrastColor($background),
            '--button-outline' => $this->hex($settings['secondary_button_color'] ?? null) ?? $primary,
        ];
    }

    private function hasButtonOverride(array $settings): bool
    {
        foreach (['button_background_color', 'button_text_color', 'secondary_button_color'] as $key) {
            if ($this->hex($settings[$key] ?? null)) {
                return true;
            }
        }

        return false;
    }

    /** @return array<string, string> Only the button variables an override actually changes. */
    private function buttonOverrides(array $settings, ?string $defaultPrimary): array
    {
        if (! $this->hasButtonOverride($settings)) {
            return [];
        }

        $all = $this->buttonVariables($settings, $defaultPrimary ?? '#000000');
        $variables = [];

        if ($this->hex($settings['button_background_color'] ?? null) || $this->hex($settings['button_text_color'] ?? null)) {
            $variables['--button-bg'] = $all['--button-bg'];
            $variables['--button-text'] = $all['--button-text'];
        }

        if ($this->hex($settings['secondary_button_color'] ?? null)) {
            $variables['--button-outline'] = $all['--button-outline'];
        }

        return $variables;
    }

    /**
     * Page Builder content stores the colors it was designed with, so builder sections made in the theme's own blue
     * follow the admin's Primary. The stored content is untouched, and colors chosen deliberately stay as they are.
     */
    public function recolorBuilderContent(array $sections, array $settings): array
    {
        $map = $this->builderColorMap($settings);

        if ($map === []) {
            return $sections;
        }

        $json = str_ireplace(array_keys($map), array_values($map), (string) json_encode($sections, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));

        return json_decode($json, true) ?? $sections;
    }

    /**
     * Which stored colors follow Primary, and what they become; the builder preview applies the same list so the
     * editor shows what the site shows.
     *
     * @return array<string, string>
     */
    public function builderColorMap(array $settings): array
    {
        $default = $this->hex($this->themes->styleDefaults(ActiveTheme::key())['primary_color'] ?? null);
        $primary = $this->hex($settings['primary_color'] ?? null);

        if (! $default || ! $primary || $default === $primary) {
            return [];
        }

        $map = [
            $default => $primary,
            'rgba('.$this->rgbTriplet($default).',' => 'rgba('.$this->rgbTriplet($primary).',',
            'rgb('.$this->rgbTriplet($default).')' => 'rgb('.$this->rgbTriplet($primary).')',
        ];

        // The lighter and neighbouring blues the theme's design uses become the same shade of Primary.
        foreach ($this->themes->styleShades(ActiveTheme::key()) as $color => $strength) {
            if ($shade = $this->hex($color)) {
                $map[$shade] = $this->mixWithWhite($primary, (float) $strength);
            }
        }

        return $map;
    }

    /**
     * The Theme colors offered in the Page Builder's color picker. `fallback` is the theme's own color, used in the
     * stored value so it still works where the admin has not changed that color.
     *
     * @return list<array{key: string, label: string, value: string, fallback: string}>
     */
    public function brandColors(array $settings): array
    {
        $defaults = $this->themes->styleDefaults(ActiveTheme::key());
        $colors = [];

        foreach ([
            'primary' => ['Primary', 'primary_color', '#2563eb'],
            'text' => ['Text', 'text_color', '#111827'],
            'background' => ['Background', 'background_color', '#ffffff'],
        ] as $key => [$label, $setting, $base]) {
            $fallback = $this->hex($defaults[$setting] ?? null) ?? $base;
            $colors[] = ['key' => $key, 'label' => $label, 'value' => $this->hex($settings[$setting] ?? null) ?? $fallback, 'fallback' => $fallback];
        }

        return $colors;
    }

    /** The color at the given strength over white: 1 is the color itself, 0.1 a pale tint. */
    private function mixWithWhite(string $hex, float $strength): string
    {
        $channels = array_map(
            fn (string $channel): string => sprintf('%02x', (int) round(hexdec($channel) * $strength + 255 * (1 - $strength))),
            str_split(ltrim($hex, '#'), 2)
        );

        return '#'.implode('', $channels);
    }

    /** @return array<string, string> */
    private function themeVariables(array $settings): array
    {
        $variables = [];

        foreach ($this->themes->styleVariables(ActiveTheme::key()) as $setting => $names) {
            $color = $this->hex($settings[$setting] ?? null);

            if (! $color) {
                continue;
            }

            foreach ((array) $names as $name) {
                if (preg_match('/^--[a-z0-9-]+$/i', (string) $name) === 1) {
                    $variables[$name] = str_ends_with($name, '-opc') ? $this->rgbTriplet($color) : $color;
                }
            }
        }

        return $variables;
    }

    private function hex(mixed $value): ?string
    {
        $value = trim((string) $value);

        return preg_match('/^#[0-9a-f]{6}$/i', $value) ? strtolower($value) : null;
    }

    private function rgbTriplet(string $hex): string
    {
        return implode(', ', array_map('hexdec', str_split(ltrim($hex, '#'), 2)));
    }

    /** White or near-black, whichever reads better on the color (the same choice the admin's preview shows). */
    private function contrastColor(string $hex): string
    {
        return $this->contrastRatio('#ffffff', $hex) >= $this->contrastRatio('#111827', $hex) ? '#ffffff' : '#111827';
    }

    private function contrastRatio(string $first, string $second): float
    {
        $lighter = max($this->luminance($first), $this->luminance($second));
        $darker = min($this->luminance($first), $this->luminance($second));

        return ($lighter + 0.05) / ($darker + 0.05);
    }

    private function luminance(string $hex): float
    {
        [$red, $green, $blue] = array_map(function (string $channel): float {
            $value = hexdec($channel) / 255;

            return $value <= 0.03928 ? $value / 12.92 : (($value + 0.055) / 1.055) ** 2.4;
        }, str_split(ltrim($hex, '#'), 2));

        return 0.2126 * $red + 0.7152 * $green + 0.0722 * $blue;
    }
}
