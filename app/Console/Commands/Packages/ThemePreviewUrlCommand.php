<?php

namespace App\Console\Commands\Packages;

use App\Services\Theme\ActiveTheme;
use App\Services\Theme\ThemeRegistryService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\URL;

/**
 * Prints a signed preview link for a theme, or the active theme's key with --active. Used by the screenshot script
 * (npm run theme:screenshots) to capture a theme without activating it.
 */
class ThemePreviewUrlCommand extends Command
{
    protected $signature = 'theme:preview-url
        {theme? : Theme key (folder name), e.g. Gofly}
        {--active : Print the active theme key instead}
        {--minutes=30 : How long the link works}';

    protected $description = 'Print a signed preview link for an installed theme.';

    public function handle(ThemeRegistryService $themes): int
    {
        if ($this->option('active')) {
            $this->line(ActiveTheme::key());

            return self::SUCCESS;
        }

        $theme = (string) $this->argument('theme');
        $key = collect($themes->keys())->first(fn (string $value): bool => strcasecmp($value, $theme) === 0);

        if ($key === null || $key === ActiveTheme::BASE) {
            $this->error("Theme [{$theme}] is not an installed theme. Installed: ".implode(', ', array_diff($themes->keys(), [ActiveTheme::BASE])));

            return self::FAILURE;
        }

        $this->line(URL::temporarySignedRoute('theme.preview', now()->addMinutes((int) $this->option('minutes')), ['theme' => $key]));

        return self::SUCCESS;
    }
}
