<?php

namespace App\Console\Commands\Packages\Make;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

class MakeModuleCommand extends Command
{
    protected $signature = 'module:make
        {name : Module name, for example Blog, CRM, Ecommerce}
        {--force : Overwrite existing generated files}
        {--icon=Box : Sidebar icon name}
        {--sort=100 : Sidebar sort order}
        {--settings=small : Settings scaffold: small, big, or none}';

    protected $description = 'Create a package-style application module.';

    public function handle(): int
    {
        $name = $this->argument('name');
        $module = $this->moduleNames($name);
        $modulePath = base_path("Modules/{$module['studly']}");
        $force = (bool) $this->option('force');
        $settingsMode = $this->settingsMode();

        if ($settingsMode === null) {
            return self::FAILURE;
        }

        if (File::exists($modulePath) && ! $force) {
            $this->components->error("Module [{$module['studly']}] already exists. Use --force to overwrite generated files.");

            return self::FAILURE;
        }

        $this->createDirectories($modulePath);
        $this->writeModuleFiles($modulePath, $module, $force, $settingsMode);

        $this->components->info("Module [{$module['studly']}] created successfully.");
        $this->line("Path: Modules/{$module['studly']}");
        $this->line("Install: php artisan package:install {$module['slug']}");
        $this->line("Settings: {$settingsMode}");

        return self::SUCCESS;
    }

    private function settingsMode(): ?string
    {
        $mode = strtolower(trim((string) $this->option('settings')));

        if (! in_array($mode, ['small', 'big', 'none'], true)) {
            $this->components->error('Invalid --settings value. Use small, big, or none.');

            return null;
        }

        return $mode;
    }

    private function createDirectories(string $modulePath): void
    {
        foreach ([
            'Config',
            'Console',
            'Database/Migrations',
            'Database/Seeders',
            'Http/Controllers/Admin',
            'Http/Middleware',
            'Http/Requests',
            'Http/Resources',
            'Models',
            'Policies',
            'Providers',
            'Repositories',
            'Resources/assets/js',
            'Resources/assets/sass',
            'Resources/js/backend/components',
            'Resources/js/backend/pages',
            'Resources/js/backend/services',
            'Resources/js/frontend/components',
            'Resources/js/frontend/pages',
            'Resources/js/frontend/services',
            'Resources/js/frontend/styles',
            'Resources/lang/backend',
            'Resources/lang/frontend',
            'Resources/lang/shared',
            'Resources/views',
            'Routes',
            'Services',
            'Tests/Feature',
            'Tests/Unit',
        ] as $directory) {
            File::ensureDirectoryExists($modulePath.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $directory));
        }
    }

    private function writeModuleFiles(string $modulePath, array $module, bool $force, string $settingsMode): void
    {
        $files = [
            'README.md' => $this->moduleReadme($module),
            'module.json' => $this->moduleJson($module),
            'composer.json' => $this->moduleComposerJson($module),
            'package.json' => $this->modulePackageJson($module),
            'Config/config.php' => $this->configPhp($module, $settingsMode),
            'Config/menus.php' => $this->menusPhp($module, $settingsMode),
            'Config/settings.php' => $this->settingsPhp($settingsMode),
            "Providers/{$module['studly']}ServiceProvider.php" => $this->serviceProvider($module),
            'Providers/RouteServiceProvider.php' => $this->routeServiceProvider($module),
            "Http/Controllers/Admin/{$module['studly']}DashboardController.php" => $this->dashboardController($module),
            'Routes/admin_api.php' => $this->adminApiRoutes($module, $settingsMode),
            'Routes/api.php' => "<?php\n\nuse Illuminate\\Support\\Facades\\Route;\n\n",
            'Routes/web.php' => "<?php\n\nuse Illuminate\\Support\\Facades\\Route;\n\n",
            "Resources/js/backend/pages/{$module['studly']}Dashboard.jsx" => $this->backendDashboardPage($module),
            'Resources/js/backend/routes.js' => $this->backendRoutesJs($module, $settingsMode),
            'Resources/js/frontend/entry.js' => $this->frontendEntryJs($module),
            'Resources/lang/backend/en.json' => $this->backendTranslations($module, $settingsMode),
            'Resources/lang/frontend/en.json' => "{}\n",
            'Resources/lang/shared/en.json' => "{}\n",
            'Resources/assets/js/app.js' => "\n",
            'Resources/assets/sass/app.scss' => "\n",
            'Database/Seeders/TranslationSeeder.php' => $this->moduleTranslationSeeder($module),
            'Database/Seeders/DatabaseSeeder.php' => $this->moduleSeeder($module),
        ];

        if ($settingsMode === 'big') {
            $files["Http/Controllers/Admin/{$module['studly']}SettingController.php"] = $this->settingsController($module);
            $files["Http/Requests/Update{$module['studly']}SettingsRequest.php"] = $this->settingsRequest($module);
            $files["Resources/js/backend/pages/{$module['studly']}Settings.jsx"] = $this->backendSettingsPage($module);
            $files["Resources/js/backend/services/{$module['variable']}SettingsService.js"] = $this->backendSettingsService($module);
        }

        foreach ($files as $relativePath => $contents) {
            $path = $modulePath.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $relativePath);

            if (File::exists($path) && ! $force) {
                continue;
            }

            File::put($path, $contents);
        }
    }

    private function moduleNames(string $name): array
    {
        $rawName = trim($name);
        $isAcronym = preg_match('/^[A-Z0-9]+$/', $rawName) === 1 && strlen($rawName) > 1;
        $studly = Str::studly($rawName);
        $words = preg_replace('/(?<=[A-Z])(?=[A-Z][a-z])|(?<=[a-z0-9])(?=[A-Z])/', ' ', $studly);
        $slug = $isAcronym ? strtolower($rawName) : Str::slug($words);
        $title = $isAcronym ? $rawName : $words;
        $variable = Str::camel($studly);

        return compact('studly', 'slug', 'title', 'variable');
    }

    private function moduleJson(array $module): string
    {
        $icon = (string) $this->option('icon');
        $sortOrder = (int) $this->option('sort');

        return json_encode([
            'slug' => $module['slug'],
            'name' => $module['title'],
            'version' => '1.0.0',
            'provider' => "Modules\\{$module['studly']}\\Providers\\{$module['studly']}ServiceProvider",
            'minimum_app_version' => '1.0.0',
            'source_type' => 'local',
            'price_type' => 'free',
            'price' => null,
            'currency' => null,
            'purchase_url' => null,
            'download_url' => null,
            'dependencies' => [],
            'icon' => $icon,
            'sort_order' => $sortOrder,
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n";
    }

    private function moduleComposerJson(array $module): string
    {
        return json_encode([
            'name' => 'gofly/'.$module['slug'],
            'description' => "{$module['title']} module for GoFly.",
            'type' => 'gofly-module',
            'autoload' => [
                'psr-4' => [
                    "Modules\\{$module['studly']}\\" => '',
                ],
            ],
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n";
    }

    private function modulePackageJson(array $module): string
    {
        return json_encode([
            'name' => '@gofly/'.$module['slug'],
            'private' => true,
            'version' => '1.0.0',
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n";
    }

    private function moduleReadme(array $module): string
    {
        return <<<MARKDOWN
# {$module['title']} Module

This module is an isolated GoFly package. Keep module-specific backend, frontend, database, translations, permissions, and configuration inside this directory.

Project-wide rules remain authoritative. Read the root `AGENTS.md`, `SKILLS.md`, and relevant files under `RULES/` before making changes.

## Structure

```text
Config/                  Fixed configuration, menus, settings, and optional sitemap source
Database/                Migrations, factories, and seeders
Http/                    Controllers, requests, middleware, and API resources
Models/                  Eloquent models and relationships
Policies/                Authorization policies
Providers/               Module service providers
Repositories/            Data-access abstractions when genuinely useful
Resources/js/backend/    Admin pages, components, routes, and services
Resources/js/frontend/   Public pages, sections, routes, services, and entry point
Resources/lang/          Backend, frontend, and shared translations
Resources/views/         Module-owned Blade views
Routes/                  Admin API, public API, and web routes
Services/                Business logic
Tests/                   Feature and unit tests
```

Create only the directories and files the module actually needs. Reuse core and module components, services, helpers, and utilities before adding new implementations.

## Backend

- Keep controllers thin and move business logic to services.
- Use Form Requests for validation and API Resources for response payloads.
- Protect server routes with middleware, policies, and permissions.
- Register every admin page in `Resources/js/backend/routes.js` with explicit `path`, `page`, `title`, and `permission` values.
- Keep API calls in frontend service files, not React page components.
- Use the shared `PageTitle` component inside a page only when its title must be dynamic. Static titles belong in the route definition.

## Frontend

- Register public routes in `Resources/js/frontend/routes.js` only when the module exposes public pages.
- Keep page and section components focused, lazy-load heavy features, and provide loading, empty, and error states.
- Use real links for crawlable navigation and keep public content accessible without authentication.
- Keep module code independent from a specific theme. Theme-specific overrides belong under the theme module adapter.

## Frontend styles and entry point

`Resources/js/frontend/entry.js` is the optional module-wide frontend entry point.

- Import module-wide shared CSS or run module-wide initialization there.
- Import component-only CSS from the component that owns it.
- Prefer Tailwind utilities when custom CSS is unnecessary.
- Never add module-specific styles to the core frontend `app.css`.
- Namespace custom selectors and CSS variables with the module slug, for example `.{$module['slug']}-card` and `--{$module['slug']}-primary`.
- If the module needs shared CSS, create `Resources/js/frontend/styles/{$module['slug']}.css` and import it from `entry.js`.

```js
import './styles/{$module['slug']}.css';
```

## Page Builder

- Put public widgets under `Resources/js/frontend/widgets`.
- Put widget metadata under `Resources/js/backend/builder` only when the module contributes builder widgets.
- Keep section data serializable and avoid browser-only work during initial render.
- Put theme-specific section presentation in a theme adapter instead of the module.

## Permissions and menus

- Define admin navigation in `Config/menus.php`.
- Use stable, module-prefixed permission keys.
- Enforce permissions on backend routes and APIs; hiding UI controls alone is not authorization.

## Translations

- Backend strings: `Resources/lang/backend/{locale}.json`
- Frontend strings: `Resources/lang/frontend/{locale}.json`
- Shared strings: `Resources/lang/shared/{locale}.json`
- Update `Database/Seeders/TranslationSeeder.php` when translation sources change.

## Sitemap and SEO

- Add `Config/sitemap.php` only when the module owns indexable public URLs.
- Generate the scaffold with `php artisan module:make-sitemap {$module['studly']}`.
- Include only canonical, public, indexable URLs and use real update timestamps.
- Page metadata must be unique and resolved on the server where possible.

## Commands

```bash
php artisan module:install {$module['studly']}
php artisan module:enable {$module['studly']}
php artisan module:disable {$module['studly']}
php artisan module:migrate {$module['studly']}
php artisan module:seed {$module['studly']}
npm run build
```

Run only commands relevant to the change. Do not modify generated `dist` files manually.

## Completion checklist

- Routes, permissions, menus, and translations are registered.
- Validation, authorization, and API response conventions are followed.
- Loading, empty, error, and permission-denied states are handled.
- Module styles remain isolated and active only when the module is enabled.
- Public URLs are added to the sitemap when appropriate.
- Relevant PHP syntax checks and the frontend production build pass.
MARKDOWN;
    }

    private function frontendEntryJs(array $module): string
    {
        return <<<JS
/**
 * Module-wide frontend entry point.
 *
 * Import shared module styles or run module-wide initialization here.
 * Import component-specific styles from the component that owns them.
 * Prefer Tailwind utilities when a custom stylesheet is unnecessary.
 *
 * Example shared stylesheet:
 * import './styles/{$module['slug']}.css';
 */
JS;
    }

    private function configPhp(array $module, string $settingsMode): string
    {
        $settingsUi = $settingsMode === 'big' ? 'page' : ($settingsMode === 'small' ? 'modal' : 'none');
        $settingsPage = $settingsMode === 'big' ? "'settings_page' => '{$module['slug']}/settings'," : "'settings_page' => null,";

        return <<<PHP
<?php

return [
    'name' => '{$module['title']}',
    'settings_ui' => '{$settingsUi}',
    {$settingsPage}

    /*
    |--------------------------------------------------------------------------
    | {$module['title']} Module Config
    |--------------------------------------------------------------------------
    |
    | Keep fixed developer options here. These values are loaded into Laravel
    | config and can be read with: config('{$module['slug']}.key')
    |
    */
    'features' => [
        'dashboard' => true,
    ],
];
PHP;
    }

    private function menusPhp(array $module, string $settingsMode): string
    {
        $icon = (string) $this->option('icon');
        $sortOrder = (int) $this->option('sort');
        $settingsChild = $settingsMode === 'big' ? <<<PHP
        [
            'slug' => '{$module['slug']}-settings',
            'name' => '{$module['title']} Settings',
            'icon' => 'Settings',
            'route' => '/{$module['slug']}/settings',
            'page' => '{$module['studly']}Settings',
            'sort_order' => 2,
            'permissions' => [
                ['{$module['slug']}-settings-edit', 'Edit {$module['title']} Settings', 'edit'],
            ],
        ],
PHP : '';

        return <<<PHP
<?php

return [
    'slug' => '{$module['slug']}',
    'name' => '{$module['title']}',
    'icon' => '{$icon}',
    'route' => null,
    'page' => null,
    'module_for' => 'admin',
    'sidebar_group' => 'Core Modules',
    'sort_order' => {$sortOrder},
    'children' => [
        [
            'slug' => '{$module['slug']}-dashboard',
            'name' => '{$module['title']} Dashboard',
            'icon' => 'LayoutDashboard',
            'route' => '/{$module['slug']}',
            'page' => '{$module['studly']}Dashboard',
            'sort_order' => 1,
            // Automatically creates the view permission:
            // {$module['slug']}-dashboard => View {$module['title']} Dashboard
            //
            // Add action permissions only when this page has actions:
            // 'permissions' => [
            //     ['{$module['slug']}-create', 'Create {$module['title']}', 'create'],
            //     ['{$module['slug']}-edit', 'Edit {$module['title']}', 'edit'],
            //     ['{$module['slug']}-delete', 'Delete {$module['title']}', 'delete'],
            // ],
        ],
{$settingsChild}
    ],
];
PHP;
    }

    private function settingsPhp(string $settingsMode): string
    {
        if ($settingsMode === 'none') {
            return <<<'PHP'
<?php

return [];
PHP;
        }

        if ($settingsMode === 'big') {
            return <<<'PHP'
<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Module Settings Defaults
    |--------------------------------------------------------------------------
    |
    | Keep only default runtime values here. The full settings page validates
    | and saves customer changes to installed_packages.settings.
    |
    */
    'general' => [
        'enabled' => true,
        'items_per_page' => 20,
        'default_status' => 'pending',
    ],
    'orders' => [
        'auto_confirm' => false,
        'hold_minutes' => 30,
        'allow_guest_checkout' => true,
    ],
    'pricing' => [
        'commission_type' => 'percentage',
        'commission_value' => 10,
        'tax_enabled' => false,
        'tax_percentage' => 0,
    ],
    'notification' => [
        'admin_email' => true,
        'customer_email' => true,
        'customer_sms' => false,
    ],
    'seo' => [
        'meta_title' => '',
        'meta_description' => '',
        'indexable' => true,
    ],
];
PHP;
        }

        return <<<'PHP'
<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Module Settings Defaults
    |--------------------------------------------------------------------------
    |
    | These values are copied to installed_packages.settings on install.
    | Use this file for runtime options that may later be editable from admin.
    |
    */
    'enabled' => true,
    'notify_admin' => false,
];
PHP;
    }

    private function serviceProvider(array $module): string
    {
        return <<<PHP
<?php

namespace Modules\\{$module['studly']}\\Providers;

use Illuminate\\Support\\ServiceProvider;

class {$module['studly']}ServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        \$this->mergeConfigFrom(__DIR__ . '/../Config/config.php', '{$module['slug']}');
    }

    public function boot(): void
    {
        //
    }
}
PHP;
    }

    private function routeServiceProvider(array $module): string
    {
        return <<<PHP
<?php

namespace Modules\\{$module['studly']}\\Providers;

use Illuminate\\Support\\ServiceProvider;

class RouteServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        //
    }
}
PHP;
    }

    private function dashboardController(array $module): string
    {
        return <<<PHP
<?php

namespace Modules\\{$module['studly']}\\Http\\Controllers\\Admin;

use App\\Http\\Controllers\\Controller;
use Illuminate\\Http\\JsonResponse;

class {$module['studly']}DashboardController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => '{$module['title']} module is enabled.',
            'data' => [
                'module' => '{$module['slug']}',
            ],
        ]);
    }
}
PHP;
    }

    private function adminApiRoutes(array $module, string $settingsMode): string
    {
        $settingsUse = $settingsMode === 'big' ? "\nuse Modules\\{$module['studly']}\\Http\\Controllers\\Admin\\{$module['studly']}SettingController;" : '';
        $settingsRoutes = $settingsMode === 'big' ? <<<PHP

Route::prefix('{$module['slug']}/settings')
    ->group(function (): void {
        Route::get('/', [{$module['studly']}SettingController::class, 'show'])
            ->middleware('role.permission:{$module['slug']}-settings');
        Route::put('/', [{$module['studly']}SettingController::class, 'update'])
            ->middleware('role.permission:{$module['slug']}-settings-edit');
    });
PHP : '';

        return <<<PHP
<?php

use Illuminate\\Support\\Facades\\Route;
use Modules\\{$module['studly']}\\Http\\Controllers\\Admin\\{$module['studly']}DashboardController;
{$settingsUse}

Route::prefix('{$module['slug']}')
    ->middleware('role.permission:{$module['slug']}-dashboard')
    ->group(function (): void {
        Route::get('/overview', {$module['studly']}DashboardController::class);
    });
{$settingsRoutes}
PHP;
    }

    private function backendTranslations(array $module, string $settingsMode): string
    {
        $translations = [
            $module['slug'] => $module['title'],
            "{$module['slug']}_dashboard" => "{$module['title']} Dashboard",
            "{$module['slug']}_module_is_enabled" => "{$module['title']} module is enabled.",
        ];

        if ($settingsMode === 'big') {
            $translations["{$module['slug']}_settings"] = "{$module['title']} Settings";
        }

        return json_encode($translations, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES)."\n";
    }

    private function backendDashboardPage(array $module): string
    {
        return <<<JSX
export default function {$module['studly']}Dashboard() {
    return (
        <div className="space-y-2">
            <h1 className="text-2xl font-semibold text-gray-900">{$module['title']} Dashboard</h1>
            <p className="text-sm text-gray-600">{$module['title']} module is ready.</p>
        </div>
    );
}
JSX;
    }

    private function settingsController(array $module): string
    {
        return <<<PHP
<?php

namespace Modules\\{$module['studly']}\\Http\\Controllers\\Admin;

use App\\Http\\Controllers\\Controller;
use App\\Models\\InstalledPackage;
use App\\Support\\ApiResponse;
use Illuminate\\Http\\JsonResponse;
use Modules\\{$module['studly']}\\Http\\Requests\\Update{$module['studly']}SettingsRequest;

class {$module['studly']}SettingController extends Controller
{
    public function show(): JsonResponse
    {
        \$module = \$this->installedModule();

        return ApiResponse::success([
            'module' => [
                'slug' => \$module->slug,
                'name' => \$module->name,
                'status' => \$module->status,
            ],
            'defaults' => \$this->defaults(),
            'settings' => \$this->settings(\$module),
        ]);
    }

    public function update(Update{$module['studly']}SettingsRequest \$request): JsonResponse
    {
        \$module = \$this->installedModule();
        \$settings = array_replace_recursive(\$this->defaults(), \$request->validated('settings', []));

        \$module->update([
            'settings' => \$settings,
        ]);

        return ApiResponse::success([
            'settings' => \$module->refresh()->settings,
        ], '{$module['title']} settings saved.');
    }

    private function installedModule(): InstalledPackage
    {
        return InstalledPackage::query()
            ->where('slug', '{$module['slug']}')
            ->where('status', '!=', InstalledPackage::STATUS_UNINSTALLED)
            ->firstOrFail();
    }

    private function settings(InstalledPackage \$module): array
    {
        return array_replace_recursive(
            \$this->defaults(),
            is_array(\$module->settings) ? \$module->settings : []
        );
    }

    private function defaults(): array
    {
        \$path = base_path('Modules/{$module['studly']}/Config/settings.php');

        return is_file(\$path) ? require \$path : [];
    }
}
PHP;
    }

    private function settingsRequest(array $module): string
    {
        return <<<PHP
<?php

namespace Modules\\{$module['studly']}\\Http\\Requests;

use Illuminate\\Foundation\\Http\\FormRequest;
use Illuminate\\Validation\\Rule;

class Update{$module['studly']}SettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'settings' => ['required', 'array'],
            'settings.general' => ['nullable', 'array'],
            'settings.general.enabled' => ['required', 'boolean'],
            'settings.general.items_per_page' => ['required', 'integer', 'min:1', 'max:200'],
            'settings.general.default_status' => ['required', 'string', Rule::in(['pending', 'confirmed', 'cancelled'])],
            'settings.orders' => ['nullable', 'array'],
            'settings.orders.auto_confirm' => ['required', 'boolean'],
            'settings.orders.hold_minutes' => ['required', 'integer', 'min:1', 'max:1440'],
            'settings.orders.allow_guest_checkout' => ['required', 'boolean'],
            'settings.pricing' => ['nullable', 'array'],
            'settings.pricing.commission_type' => ['required', 'string', Rule::in(['percentage', 'fixed'])],
            'settings.pricing.commission_value' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'settings.pricing.tax_enabled' => ['required', 'boolean'],
            'settings.pricing.tax_percentage' => ['required', 'numeric', 'min:0', 'max:100'],
            'settings.notification' => ['nullable', 'array'],
            'settings.notification.admin_email' => ['required', 'boolean'],
            'settings.notification.customer_email' => ['required', 'boolean'],
            'settings.notification.customer_sms' => ['required', 'boolean'],
            'settings.seo' => ['nullable', 'array'],
            'settings.seo.meta_title' => ['nullable', 'string', 'max:190'],
            'settings.seo.meta_description' => ['nullable', 'string', 'max:500'],
            'settings.seo.indexable' => ['required', 'boolean'],
        ];
    }
}
PHP;
    }

    private function backendSettingsService(array $module): string
    {
        return <<<JS
import api from "@backend/api/axios";

const baseUrl = "/{$module['slug']}/settings";

export const {$module['variable']}SettingsService = {
    show: () => api.get(baseUrl),
    update: (settings) => api.put(baseUrl, { settings }),
};
JS;
    }

    private function backendSettingsPage(array $module): string
    {
        return <<<JSX
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Bell, BriefcaseBusiness, CalendarCheck, LoaderCircle, ReceiptText, RotateCcw, Save, Search, Settings } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Button } from "@backend/components/ui/button";
import { Card, CardContent } from "@backend/components/ui/card";
import { Input } from "@backend/components/ui/input";
import { Skeleton } from "@backend/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@backend/components/ui/tabs";
import { toastNotify } from "@backend/utils/toast";
import { {$module['variable']}SettingsService } from "../services/{$module['variable']}SettingsService";

const sections = [
    { value: "general", label: "General", icon: Settings },
    { value: "orders", label: "Orders", icon: CalendarCheck },
    { value: "pricing", label: "Pricing", icon: ReceiptText },
    { value: "notification", label: "Notification", icon: Bell },
    { value: "seo", label: "SEO", icon: Search },
];

export default function {$module['studly']}Settings() {
    const navigate = useNavigate();
    const [settings, setSettings] = useState(null);
    const [defaults, setDefaults] = useState({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let active = true;

        {$module['variable']}SettingsService.show()
            .then((response) => {
                if (!active) {
                    return;
                }

                setSettings(response.data?.data?.settings || {});
                setDefaults(response.data?.data?.defaults || {});
            })
            .catch((error) => {
                toastNotify.error(error.response?.data?.message || "Failed to load settings");
            })
            .finally(() => {
                if (active) {
                    setLoading(false);
                }
            });

        return () => {
            active = false;
        };
    }, []);

    const summary = useMemo(() => {
        if (!settings) {
            return [];
        }

        return [
            ["Status", settings.general?.enabled ? "Enabled" : "Disabled"],
            ["Orders", settings.orders?.auto_confirm ? "Auto confirm" : "Manual review"],
            ["Commission", `\${settings.pricing?.commission_value || 0} \${settings.pricing?.commission_type === "fixed" ? "fixed" : "%"}`],
            ["Notifications", [settings.notification?.admin_email, settings.notification?.customer_email, settings.notification?.customer_sms].filter(Boolean).length],
        ];
    }, [settings]);

    const setValue = (path, value) => {
        setSettings((current) => setNestedValue(current || {}, path, value));
    };

    const handleReset = () => {
        setSettings(defaults || {});
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setSaving(true);

        try {
            const response = await {$module['variable']}SettingsService.update(settings || {});

            setSettings(response.data?.data?.settings || settings);
            toastNotify.success(response.data?.message || "Settings saved.");
        } catch (error) {
            toastNotify.error(error.response?.data?.message || "Failed to save settings");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-5 p-4 md:p-6">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                        <BriefcaseBusiness className="size-4" />
                        {$module['title']}
                    </div>
                    <h1 className="mt-1 text-2xl font-semibold tracking-normal text-foreground">{$module['title']} Settings</h1>
                    <p className="mt-1 text-sm text-muted-foreground">Control module defaults, order behavior, pricing, notifications, and SEO.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="outline" title="Back to module dashboard" onClick={() => navigate("/admin/{$module['slug']}")}>
                        <ArrowLeft />
                        Dashboard
                    </Button>
                    <Button type="button" variant="outline" title="Reset to defaults" disabled={loading || saving} onClick={handleReset}>
                        <RotateCcw />
                        Reset
                    </Button>
                    <Button type="submit" form="{$module['slug']}-settings-form" title="Save settings" disabled={loading || saving}>
                        {saving ? <LoaderCircle className="animate-spin" /> : <Save />}
                        Save
                    </Button>
                </div>
            </div>

            {loading ? (
                <div className="space-y-4">
                    <Skeleton className="h-20 w-full rounded-lg" />
                    <Skeleton className="h-96 w-full rounded-lg" />
                </div>
            ) : (
                <form id="{$module['slug']}-settings-form" className="space-y-5" onSubmit={handleSubmit}>
                    <div className="grid gap-3 md:grid-cols-4">
                        {summary.map(([label, value]) => (
                            <Card key={label} className="rounded-lg">
                                <CardContent className="p-4">
                                    <div className="text-xs font-medium uppercase text-muted-foreground">{label}</div>
                                    <div className="mt-1 text-lg font-semibold text-foreground">{value}</div>
                                </CardContent>
                            </Card>
                        ))}
                    </div>

                    <Card className="rounded-lg">
                        <CardContent className="p-4 md:p-5">
                            <Tabs defaultValue="general">
                                <TabsList className="flex h-auto flex-wrap justify-start">
                                    {sections.map((section) => {
                                        const Icon = section.icon;

                                        return (
                                            <TabsTrigger key={section.value} value={section.value} className="gap-2">
                                                <Icon className="size-4" />
                                                {section.label}
                                            </TabsTrigger>
                                        );
                                    })}
                                </TabsList>

                                <TabsContent value="general" className="mt-5">
                                    <SettingsGrid>
                                        <ToggleField label="Module Enabled" checked={Boolean(settings.general?.enabled)} onChange={(value) => setValue(["general", "enabled"], value)} />
                                        <NumberField label="Items Per Page" value={settings.general?.items_per_page} min={1} max={200} onChange={(value) => setValue(["general", "items_per_page"], value)} />
                                        <SelectField label="Default Status" value={settings.general?.default_status} options={["pending", "confirmed", "cancelled"]} onChange={(value) => setValue(["general", "default_status"], value)} />
                                    </SettingsGrid>
                                </TabsContent>

                                <TabsContent value="orders" className="mt-5">
                                    <SettingsGrid>
                                        <ToggleField label="Auto Confirm Orders" checked={Boolean(settings.orders?.auto_confirm)} onChange={(value) => setValue(["orders", "auto_confirm"], value)} />
                                        <NumberField label="Hold Minutes" value={settings.orders?.hold_minutes} min={1} max={1440} onChange={(value) => setValue(["orders", "hold_minutes"], value)} />
                                        <ToggleField label="Allow Guest Checkout" checked={Boolean(settings.orders?.allow_guest_checkout)} onChange={(value) => setValue(["orders", "allow_guest_checkout"], value)} />
                                    </SettingsGrid>
                                </TabsContent>

                                <TabsContent value="pricing" className="mt-5">
                                    <SettingsGrid>
                                        <SelectField label="Commission Type" value={settings.pricing?.commission_type} options={["percentage", "fixed"]} onChange={(value) => setValue(["pricing", "commission_type"], value)} />
                                        <NumberField label="Commission Value" value={settings.pricing?.commission_value} min={0} onChange={(value) => setValue(["pricing", "commission_value"], value)} />
                                        <ToggleField label="Tax Enabled" checked={Boolean(settings.pricing?.tax_enabled)} onChange={(value) => setValue(["pricing", "tax_enabled"], value)} />
                                        <NumberField label="Tax Percentage" value={settings.pricing?.tax_percentage} min={0} max={100} onChange={(value) => setValue(["pricing", "tax_percentage"], value)} />
                                    </SettingsGrid>
                                </TabsContent>

                                <TabsContent value="notification" className="mt-5">
                                    <SettingsGrid>
                                        <ToggleField label="Admin Email" checked={Boolean(settings.notification?.admin_email)} onChange={(value) => setValue(["notification", "admin_email"], value)} />
                                        <ToggleField label="Customer Email" checked={Boolean(settings.notification?.customer_email)} onChange={(value) => setValue(["notification", "customer_email"], value)} />
                                        <ToggleField label="Customer SMS" checked={Boolean(settings.notification?.customer_sms)} onChange={(value) => setValue(["notification", "customer_sms"], value)} />
                                    </SettingsGrid>
                                </TabsContent>

                                <TabsContent value="seo" className="mt-5">
                                    <div className="grid gap-4">
                                        <TextField label="Meta Title" value={settings.seo?.meta_title} onChange={(value) => setValue(["seo", "meta_title"], value)} />
                                        <TextareaField label="Meta Description" value={settings.seo?.meta_description} onChange={(value) => setValue(["seo", "meta_description"], value)} />
                                        <ToggleField label="Indexable" checked={Boolean(settings.seo?.indexable)} onChange={(value) => setValue(["seo", "indexable"], value)} />
                                    </div>
                                </TabsContent>
                            </Tabs>
                        </CardContent>
                    </Card>
                </form>
            )}
        </div>
    );
}

function SettingsGrid({ children }) {
    return <div className="grid gap-4 md:grid-cols-2">{children}</div>;
}

function ToggleField({ label, checked, onChange }) {
    return (
        <label className="flex items-center justify-between gap-4 rounded-md border bg-white px-4 py-3 text-sm">
            <span className="font-medium text-foreground">{label}</span>
            <input type="checkbox" className="size-5 rounded border-slate-300" checked={checked} onChange={(event) => onChange(event.target.checked)} />
        </label>
    );
}

function NumberField({ label, value, min = 0, max, onChange }) {
    return (
        <label className="grid gap-1 text-sm font-medium text-foreground">
            <span>{label}</span>
            <Input type="number" min={min} max={max} value={value ?? 0} onChange={(event) => onChange(Number(event.target.value))} />
        </label>
    );
}

function TextField({ label, value, onChange }) {
    return (
        <label className="grid gap-1 text-sm font-medium text-foreground">
            <span>{label}</span>
            <Input value={value ?? ""} onChange={(event) => onChange(event.target.value)} />
        </label>
    );
}

function TextareaField({ label, value, onChange }) {
    return (
        <label className="grid gap-1 text-sm font-medium text-foreground">
            <span>{label}</span>
            <textarea className="min-h-28 rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]" value={value ?? ""} onChange={(event) => onChange(event.target.value)} />
        </label>
    );
}

function SelectField({ label, value, options, onChange }) {
    return (
        <label className="grid gap-1 text-sm font-medium text-foreground">
            <span>{label}</span>
            <select className="h-9 rounded-md border border-input bg-background px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]" value={value ?? ""} onChange={(event) => onChange(event.target.value)}>
                {options.map((option) => (
                    <option key={option} value={option}>{titleCase(option)}</option>
                ))}
            </select>
        </label>
    );
}

function setNestedValue(source, path, value) {
    const next = { ...source };
    let cursor = next;

    path.forEach((segment, index) => {
        if (index === path.length - 1) {
            cursor[segment] = value;
            return;
        }

        cursor[segment] = { ...(cursor[segment] || {}) };
        cursor = cursor[segment];
    });

    return next;
}

function titleCase(value) {
    return String(value || "").replace(/[_-]+/g, " ").replace(/\\b\\w/g, (letter) => letter.toUpperCase());
}
JSX;
    }

    private function backendRoutesJs(array $module, string $settingsMode): string
    {
        $settingsRoute = $settingsMode === 'big' ? <<<JS
    {
        path: "{$module['slug']}/settings",
        page: "{$module['studly']}Settings",
        title: "{$module['title']} Settings",
        permission: "{$module['slug']}-settings",
    },
JS : '';

        return <<<JS
/**
 * Backend route registry for this module.
 *
 * `path` is relative to `/admin`, `page` must match a component exported
 * from `Resources/js/backend/pages`, `title` controls the browser tab, and
 * `permission` is enforced before the page renders.
 *
 * Add one explicit object per page; do not derive titles from URL slugs.
 */
export default [
    {
        path: "{$module['slug']}",
        page: "{$module['studly']}Dashboard",
        title: "{$module['title']} Dashboard",
        permission: "{$module['slug']}-dashboard",
    },
{$settingsRoute}
];
JS;
    }

    private function moduleSeeder(array $module): string
    {
        return <<<PHP
<?php

namespace Modules\\{$module['studly']}\\Database\\Seeders;

use Illuminate\\Database\\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        \$this->call([
            TranslationSeeder::class,
        ]);
    }
}
PHP;
    }

    private function moduleTranslationSeeder(array $module): string
    {
        return <<<PHP
<?php

namespace Modules\\{$module['studly']}\\Database\\Seeders;

use App\\Services\\Translations\\TranslationFileSeeder;
use Illuminate\\Database\\Seeder;

class TranslationSeeder extends Seeder
{
    public function run(TranslationFileSeeder \$translations): void
    {
        \$translations->seedFromBasePath(dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'Resources' . DIRECTORY_SEPARATOR . 'lang');
    }
}
PHP;
    }
}
