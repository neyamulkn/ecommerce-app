<?php

namespace App\Console\Commands\Packages\Make;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

class MakeThemeCommand extends Command
{
    protected $signature = 'theme:make
        {name : Theme name, for example Gofly, StoreFront}
        {--force : Overwrite existing generated files}
        {--description= : Short description stored in theme.json}
        {--author=GoFly : Author stored in theme.json}';

    protected $description = 'Create a global frontend theme package, following the shape of Gofly.';

    public function handle(): int
    {
        $theme = $this->themeNames((string) $this->argument('name'));
        $themePath = resource_path("js/themes/{$theme['studly']}");
        $force = (bool) $this->option('force');

        if (File::isDirectory($themePath) && File::isFile($themePath.DIRECTORY_SEPARATOR.'theme.json') && ! $force) {
            $this->components->error("Theme [{$theme['studly']}] already exists. Use --force to overwrite generated files.");

            return self::FAILURE;
        }

        $this->createDirectories($themePath);
        $this->writeThemeFiles($themePath, $theme, $force);

        $this->components->info("Theme [{$theme['studly']}] created successfully.");
        $this->line("Path: resources/js/themes/{$theme['studly']}");
        $this->newLine();
        $this->line('Next steps:');
        $this->line("  1. Build it:    node resources/js/build-packages/build-runtime-packages.mjs --theme={$theme['studly']}");
        $this->line('  2. Activate it: Admin panel -> Settings -> Theme -> Active Frontend Theme');
        $this->newLine();
        $this->line('To restyle a specific module (e.g. Ecommerce), add an adapter under:');
        $this->line("  resources/js/themes/{$theme['studly']}/modules/{ModuleName}/");
        $this->line('with the same widgets/, pages/, builder/ shape as the theme itself.');

        return self::SUCCESS;
    }

    private function createDirectories(string $themePath): void
    {
        foreach ([
            'layouts/partials',
            'components',
            'widgets',
            'builder/settings/contents',
            'builder/settings/style',
            'assets/styles',
            'assets/images',
            'assets/fonts',
            'assets/scripts',
            'modules',
        ] as $directory) {
            File::ensureDirectoryExists($themePath.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $directory));
        }
    }

    private function writeThemeFiles(string $themePath, array $theme, bool $force): void
    {
        $files = [
            'theme.json' => $this->themeJson($theme),
            'layouts/MainLayout.jsx' => $this->mainLayout($theme),
            'layouts/partials/Header.jsx' => $this->header($theme),
            'layouts/partials/Footer.jsx' => $this->footer(),
            'components/Logo.jsx' => $this->logo($theme),
            'widgets/Hero.jsx' => $this->heroSection($theme),
            'builder/widgetList.js' => $this->widgetList($theme),
            'assets/styles/theme.css' => $this->themeCss($theme),
        ];

        foreach ($files as $relativePath => $contents) {
            $path = $themePath.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $relativePath);

            if (File::exists($path) && ! $force) {
                continue;
            }

            File::put($path, $contents);
        }
    }

    private function themeNames(string $name): array
    {
        $rawName = trim($name);
        $isAcronym = preg_match('/^[A-Z0-9]+$/', $rawName) === 1 && strlen($rawName) > 1;
        $studly = Str::studly($rawName);
        $slug = $isAcronym ? strtolower($rawName) : Str::slug(Str::snake($studly, ' '));
        $title = $isAcronym ? $rawName : Str::headline($studly);

        return compact('studly', 'slug', 'title');
    }

    private function themeJson(array $theme): string
    {
        $description = (string) ($this->option('description') ?: "{$theme['title']} frontend theme.");
        $author = (string) $this->option('author');

        return json_encode([
            'key' => $theme['studly'],
            'name' => $theme['title'],
            'version' => '1.0.0',
            'description' => $description,
            'author' => $author,
            'minimum_app_version' => '1.0.0',
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n";
    }

    private function mainLayout(array $theme): string
    {
        return <<<'JSX'
import { Outlet } from 'react-router-dom';

import '../assets/styles/theme.css';
import Footer from './partials/Footer';
import Header from './partials/Header';

export default function MainLayout() {
    return (
        <div className="flex min-h-screen flex-col font-sans antialiased">
            <Header />
            <main className="flex-1">
                <Outlet />
            </main>
            <Footer />
        </div>
    );
}
JSX;
    }

    private function header(array $theme): string
    {
        return <<<'JSX'
import FrontendLink from '@frontend/components/navigation/FrontendLink';
import FrontendLogoLink from '@frontend/components/navigation/FrontendLogoLink';
import useFrontendMenu from '@frontend/hooks/useFrontendMenu';

export default function Header() {
    const items = useFrontendMenu('header_primary');

    return (
        <header className="border-b border-gray-200 bg-white">
            <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
                <FrontendLogoLink />
                {items.length > 0 && (
                    <nav className="flex items-center gap-6 text-sm font-medium text-gray-700">
                        {items.map((item) => (
                            <FrontendLink key={item.id} href={item.href} target={item.target}>
                                {item.label}
                            </FrontendLink>
                        ))}
                    </nav>
                )}
            </div>
        </header>
    );
}
JSX;
    }

    private function footer(): string
    {
        return <<<'JSX'
import FrontendFooterRegion from '@frontend/components/layout/FrontendFooterRegion';

export default function Footer() {
    return <FrontendFooterRegion />;
}
JSX;
    }

    private function logo(array $theme): string
    {
        return <<<JSX
export default function Logo() {
    return (
        <span className="text-lg font-semibold tracking-tight text-gray-900">
            {$theme['title']}
        </span>
    );
}
JSX;
    }

    private function heroSection(array $theme): string
    {
        return <<<JSX
// Overrides the core "Hero" section catalogue-wide while this theme is active.
// Delete this file if {$theme['title']} should keep the built-in Hero instead.
export default function Hero({ data = {}, settings = {} }) {
    return (
        <section className="bg-gray-900 px-6 py-24 text-center text-white">
            <p className="text-sm font-semibold uppercase tracking-wide text-gray-400">
                {data.eyebrow || 'Eyebrow'}
            </p>
            <h1 className="mx-auto mt-3 max-w-2xl text-4xl font-bold">
                {data.title || 'Headline goes here'}
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-gray-300">
                {data.description || 'Supporting description goes here.'}
            </p>
            {data.buttonText && (
                <a
                    href={data.buttonLink || '#'}
                    className="mt-8 inline-block rounded-md bg-white px-6 py-3 font-medium text-gray-900"
                >
                    {data.buttonText}
                </a>
            )}
        </section>
    );
}
JSX;
    }

    private function widgetList(array $theme): string
    {
        return <<<JS
// Core-level widget catalogue additions/overrides for {$theme['title']}.
// Anything listed here overrides a core widget of the same "type" while this
// theme is active, and is merged alongside (not instead of) the core catalogue.
//
// To restyle one specific module's widgets instead (e.g. Ecommerce), add a
// builder/widgetList.js under modules/{ModuleName}/ rather than here.
export default [
    // {
    //     id: 'core',
    //     title: 'Theme',
    //     source: 'theme',
    //     widgets: [
    //         {
    //             type: 'Hero',
    //             label: 'Hero',
    //             icon: 'PanelsTopLeft',
    //             sortOrder: 10,
    //             availableIn: ['page'],
    //             defaultContent: { eyebrow: '', title: '', description: '', buttonText: '', buttonLink: '' },
    //             defaultSettings: {},
    //             fields: [],
    //         },
    //     ],
    // },
];
JS;
    }

    private function themeCss(array $theme): string
    {
        return <<<CSS
/* {$theme['title']} theme styles. Imported once from layouts/MainLayout.jsx. */

CSS;
    }
}
