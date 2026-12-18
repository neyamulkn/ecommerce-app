<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpdateAnalyticsSettingsRequest;
use App\Http\Requests\Admin\UpdateCustomerPortalSettingsRequest;
use App\Http\Requests\Admin\UpdateGeneralSettingsRequest;
use App\Http\Requests\Admin\UpdateSocialSettingsRequest;
use App\Models\Currency;
use App\Models\Language;
use App\Models\SiteSetting;
use App\Services\AnalyticsSettingsService;
use App\Services\CommunicationProviderTemplateService;
use App\Services\CurrencyService;
use App\Services\CustomerPortalSettingsService;
use App\Services\FrontendSettingsService;
use App\Services\NotificationSettingsService;
use App\Services\Queue\QueueHealthService;
use App\Services\RealtimeSettingsService;
use App\Services\Seo\SitemapGenerator;
use App\Services\SiteSettingService;
use App\Services\SocialSettingsService;
use App\Services\Theme\ActiveTheme;
use App\Services\Theme\ThemeRegistryService;
use App\Support\BusinessHours;
use App\Support\TimezoneCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Validation\Rule;
use RuntimeException;

class SiteSettingController extends Controller
{
    private const THEME_STYLE_DEFAULTS = [
        'primary_color' => '#2563EB',
        'secondary_color' => '#0F766E',
        'accent_color' => '#F59E0B',
        'background_color' => '#FFFFFF',
        'text_color' => '#111827',
        'corner_style' => 'soft',
        'button_background_color' => null,
        'button_text_color' => null,
        'secondary_button_color' => null,
    ];

    public function __construct(private readonly FrontendSettingsService $frontendSettings) {}

    public function general()
    {
        $settings = $this->generalSettings();
        $settings['timezone_options'] = TimezoneCatalog::options();

        return response()->json([
            'status' => true,
            'data' => $settings,
        ]);
    }

    public function timezones(): JsonResponse
    {
        return response()->json([
            'status' => true,
            'data' => TimezoneCatalog::options(),
        ]);
    }

    public function updateGeneral(UpdateGeneralSettingsRequest $request, CurrencyService $currencies)
    {
        $validated = $request->validated();

        if (array_key_exists('business_hours_enabled', $validated)) {
            $validated['business_hours_enabled'] = (bool) $validated['business_hours_enabled'];
        }
        foreach (['business_hours', 'business_hours_exceptions'] as $field) {
            if (isset($validated[$field])) {
                $validated[$field] = array_map(fn (array $row): array => [
                    ...$row,
                    'closed' => (bool) $row['closed'],
                ], $validated[$field]);
            }
        }

        if (isset($validated['currency'])) {
            $validated['currency'] = strtoupper((string) $validated['currency']);
        }

        $settings = array_replace($this->generalSettings(), $validated);

        DB::transaction(function () use ($settings, $currencies) {
            SiteSettingService::updateOrCreate('site_settings', $settings);

            if (($settings['currency'] ?? '') !== '') {
                $currencies->synchronizeBaseCurrency((string) $settings['currency']);
            }

            $defaultLanguage = (string) ($settings['default_language'] ?? '');

            if ($defaultLanguage !== '') {
                Language::query()->update(['is_default' => false]);
                Language::query()
                    ->where('code', $defaultLanguage)
                    ->where('status', true)
                    ->update(['is_default' => true]);

                SiteSettingService::updateOrCreate('default_language', $defaultLanguage);
                config(['app.locale' => $defaultLanguage]);
                app()->setLocale($defaultLanguage);
            }
        });

        SiteSettingService::forgetCache('site_settings');
        config(['app.schedule_timezone' => (string) $settings['business_timezone']]);
        FrontendSettingsService::forgetReferenceData();

        if (app()->configurationIsCached()) {
            Artisan::call('config:clear');
        }

        return response()->json([
            'status' => true,
            'message' => 'General settings saved successfully.',
            'data' => $settings,
        ]);
    }

    public function branding()
    {
        return response()->json([
            'status' => true,
            'data' => $this->brandingSettings(),
        ]);
    }

    public function customerPortal(
        CustomerPortalSettingsService $settings,
        NotificationSettingsService $notifications,
        CommunicationProviderTemplateService $providerTemplates,
    ): JsonResponse {
        return response()->json([
            'success' => true,
            'message' => 'Customer portal settings retrieved successfully.',
            'data' => $settings->all(),
            'meta' => [
                'social_providers' => $settings->socialProviderConfiguration(),
                'communication_channels' => [
                    'email' => $notifications->isChannelConfigured('email'),
                    'sms' => $notifications->isChannelConfigured('sms'),
                    'whatsapp' => $notifications->isChannelConfigured('whatsapp'),
                ],
                'whatsapp_authentication_templates' => $providerTemplates
                    ->approvedOptions('whatsapp')
                    ->where('category', 'authentication')
                    ->map(fn ($template): array => [
                        'id' => $template->id,
                        'name' => $template->name,
                        'language' => $template->language,
                    ])
                    ->values()
                    ->all(),
                'phone_countries' => $settings->phoneCountryOptions(),
                'site_default_country' => $settings->siteDefaultCountryCode(),
            ],
        ]);
    }

    public function updateCustomerPortal(
        UpdateCustomerPortalSettingsRequest $request,
        CustomerPortalSettingsService $settings,
        NotificationSettingsService $notifications,
        CommunicationProviderTemplateService $providerTemplates,
    ): JsonResponse {
        return response()->json([
            'success' => true,
            'message' => 'Customer portal settings saved successfully.',
            'data' => $settings->update($request->validated()),
            'meta' => [
                'social_providers' => $settings->socialProviderConfiguration(),
                'communication_channels' => [
                    'email' => $notifications->isChannelConfigured('email'),
                    'sms' => $notifications->isChannelConfigured('sms'),
                    'whatsapp' => $notifications->isChannelConfigured('whatsapp'),
                ],
                'whatsapp_authentication_templates' => $providerTemplates
                    ->approvedOptions('whatsapp')
                    ->where('category', 'authentication')
                    ->map(fn ($template): array => [
                        'id' => $template->id,
                        'name' => $template->name,
                        'language' => $template->language,
                    ])
                    ->values()
                    ->all(),
                'phone_countries' => $settings->phoneCountryOptions(),
                'site_default_country' => $settings->siteDefaultCountryCode(),
            ],
        ]);
    }

    public function social(SocialSettingsService $socialSettings)
    {
        return response()->json([
            'status' => true,
            'data' => $socialSettings->all(),
        ]);
    }

    public function analytics(AnalyticsSettingsService $analyticsSettings): JsonResponse
    {
        return response()->json([
            'status' => true,
            'data' => $analyticsSettings->all(),
        ]);
    }

    public function updateAnalytics(
        UpdateAnalyticsSettingsRequest $request,
        AnalyticsSettingsService $analyticsSettings,
    ): JsonResponse {
        return response()->json([
            'status' => true,
            'message' => 'Analytics settings saved successfully.',
            'data' => $analyticsSettings->update($request->validated()),
        ]);
    }

    public function updateSocial(
        UpdateSocialSettingsRequest $request,
        SocialSettingsService $socialSettings,
    ) {
        return response()->json([
            'status' => true,
            'message' => 'Social media settings saved successfully.',
            'data' => $socialSettings->update($request->validated()),
        ]);
    }

    public function updateBranding(Request $request)
    {
        $validated = $request->validate([
            'main_logo' => ['nullable', 'string', 'max:500'],
            'admin_logo' => ['nullable', 'string', 'max:500'],
            'admin_sidebar_logo' => ['nullable', 'string', 'max:500'],
            'invoice_logo' => ['nullable', 'string', 'max:500'],
            'email_logo' => ['nullable', 'string', 'max:500'],
            'favicon' => ['nullable', 'string', 'max:500'],
            'app_icon' => ['nullable', 'string', 'max:500'],
        ]);

        $settings = array_replace($this->brandingSettings(), $validated);
        SiteSettingService::updateOrCreate('branding_settings', $settings);

        return response()->json([
            'status' => true,
            'message' => 'Branding settings saved successfully.',
            'data' => $settings,
        ]);
    }

    public function theme(ThemeRegistryService $themes)
    {
        $settings = $this->themeSettings();
        if (! in_array($settings['active_theme'], $themes->keys(), true)) {
            $settings['active_theme'] = 'default';
        }

        return response()->json([
            'status' => true,
            'data' => $settings,
            'available_themes' => $themes->themes(),
            'meta' => [
                // What "Use theme defaults" restores, and the brand settings the active theme declares in theme.json.
                'style_defaults' => array_replace(self::THEME_STYLE_DEFAULTS, $themes->styleDefaults($settings['active_theme'])),
                'style_settings' => array_keys($themes->styleVariables($settings['active_theme'])),
            ],
        ]);
    }

    public function seo()
    {
        return response()->json([
            'status' => true,
            'data' => $this->seoOnlySettings(),
        ]);
    }

    public function sitemap()
    {
        return response()->json([
            'status' => true,
            'data' => $this->sitemapSettingsWithInfo(),
        ]);
    }

    public function updateTheme(Request $request)
    {
        $validated = $request->validate([
            'primary_color' => ['required', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'secondary_color' => ['required', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'accent_color' => ['required', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'background_color' => ['required', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'text_color' => ['required', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'corner_style' => ['required', 'string', Rule::in(['soft', 'balanced', 'sharp'])],
            // Optional button overrides: empty means the color comes from Primary.
            'button_background_color' => ['sometimes', 'nullable', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'button_text_color' => ['sometimes', 'nullable', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'secondary_button_color' => ['sometimes', 'nullable', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
        ]);

        $settings = array_replace($this->themeSettings(), $validated);
        SiteSettingService::updateOrCreate('theme_settings', $settings);

        return response()->json([
            'status' => true,
            'message' => 'Theme settings saved successfully.',
            'data' => $settings,
        ]);
    }

    public function updateSeo(Request $request)
    {
        $validated = $request->validate([
            'default_meta_title' => ['nullable', 'string', 'max:255'],
            'default_meta_description' => ['nullable', 'string', 'max:500'],
            'default_keywords' => ['nullable', 'string', 'max:255'],
            'default_og_title' => ['nullable', 'string', 'max:255'],
            'default_og_description' => ['nullable', 'string', 'max:500'],
            'default_og_image' => ['nullable', 'string', 'max:500'],
            'twitter_card' => ['required', 'string', Rule::in(['summary', 'summary_large_image'])],
            'robots' => ['required', 'string', Rule::in(['index,follow', 'index,nofollow', 'noindex,follow', 'noindex,nofollow'])],
            'canonical_base_url' => ['nullable', 'url', 'max:255'],
            'structured_data' => ['nullable', 'array'],
        ]);

        $settings = array_replace($this->seoSettings(), $validated);
        SiteSettingService::updateOrCreate('seo_settings', $settings);

        return response()->json([
            'status' => true,
            'message' => 'SEO settings saved successfully.',
            'data' => $this->seoOnlySettings($settings),
        ]);
    }

    public function updateSitemap(Request $request)
    {
        $validated = $request->validate([
            'enable_sitemap' => ['required', 'boolean'],
            'robots_txt' => ['nullable', 'string', 'max:2000'],
        ]);

        $settings = array_replace($this->seoSettings(), $validated);
        $settings['robots_txt'] = $this->normalizeRobotsTxt($settings['robots_txt'] ?? null);

        DB::transaction(function () use ($settings) {
            SiteSettingService::updateOrCreate('seo_settings', $settings);
            $this->syncRobotsTxtFile($settings['robots_txt']);
        });

        SitemapGenerator::forgetCache();

        return response()->json([
            'status' => true,
            'message' => 'Sitemap settings saved successfully.',
            'data' => $this->sitemapSettingsWithInfo($settings),
        ]);
    }

    public function clearSitemapCache()
    {
        SitemapGenerator::forgetCache();

        return response()->json([
            'status' => true,
            'message' => 'Sitemap cache cleared successfully.',
            'data' => $this->sitemapSettingsWithInfo(),
        ]);
    }

    public function notifications(
        NotificationSettingsService $notifications,
        QueueHealthService $queueHealth,
    ) {
        $settings = $notifications->all();
        $queue = $queueHealth->dashboard();
        $settings['delivery_queue'] = Arr::only($queue, [
            'worker_required',
            'online_workers',
            'pending_jobs',
            'health_status',
            'health_message',
            'last_worker_heartbeat',
        ]);

        return response()->json([
            'status' => true,
            'data' => $settings,
        ]);
    }

    public function updateNotifications(Request $request, NotificationSettingsService $notifications)
    {
        $validated = $request->validate([
            'event_rules' => ['nullable', 'array'],
            'event_rules.*' => ['array'],
            'event_rules.*.*' => ['array'],
            'event_rules.*.*.*' => ['array'],
            'event_rules.*.*.*.email' => ['required', 'boolean'],
            'event_rules.*.*.*.sms' => ['required', 'boolean'],
            'realtime' => ['nullable', 'array'],
            'realtime.enabled' => ['nullable', 'boolean'],
            'realtime.provider' => ['nullable', 'string', Rule::in(['reverb', 'pusher'])],
            'realtime.use_env_config' => ['nullable', 'boolean'],
            'realtime.reverb' => ['nullable', 'array'],
            'realtime.reverb.app_id' => ['nullable', 'string', 'max:190'],
            'realtime.reverb.app_key' => ['nullable', 'string', 'max:190'],
            'realtime.reverb.app_secret' => ['nullable', 'string', 'max:1000'],
            'realtime.reverb.host' => ['nullable', 'string', 'max:190'],
            'realtime.reverb.port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'realtime.reverb.scheme' => ['nullable', 'string', Rule::in(['http', 'https'])],
            'realtime.pusher' => ['nullable', 'array'],
            'realtime.pusher.app_id' => ['nullable', 'string', 'max:190'],
            'realtime.pusher.app_key' => ['nullable', 'string', 'max:190'],
            'realtime.pusher.app_secret' => ['nullable', 'string', 'max:1000'],
            'realtime.pusher.cluster' => ['nullable', 'string', 'max:80'],
            'realtime.pusher.host' => ['nullable', 'string', 'max:190'],
            'realtime.pusher.port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'realtime.pusher.scheme' => ['nullable', 'string', Rule::in(['http', 'https'])],
        ]);

        return response()->json([
            'status' => true,
            'message' => 'Notification settings saved successfully.',
            'data' => $notifications->update($validated),
        ]);
    }

    public function updateNotificationRule(Request $request, NotificationSettingsService $notifications)
    {
        $validated = $request->validate([
            'module' => ['required', 'string', 'max:120'],
            'group' => ['required', 'string', 'max:120'],
            'event' => ['required', 'string', 'max:160'],
            'channel' => ['required', Rule::in(['email', 'sms'])],
            'enabled' => ['required', 'boolean'],
        ]);

        return response()->json([
            'status' => true,
            'message' => 'Notification rule updated successfully.',
            'data' => $notifications->updateEventRule(
                $validated['module'],
                $validated['group'],
                $validated['event'],
                $validated['channel'],
                $validated['enabled'],
            ),
        ]);
    }

    public function realtime(RealtimeSettingsService $realtime)
    {
        return response()->json([
            'status' => true,
            'data' => $realtime->all(),
        ]);
    }

    public function realtimeClientConfig(RealtimeSettingsService $realtime)
    {
        return response()->json([
            'status' => true,
            'data' => $realtime->clientConfig(),
        ]);
    }

    public function updateRealtime(Request $request, RealtimeSettingsService $realtime)
    {
        $validated = $request->validate([
            'enabled' => ['required', 'boolean'],
            'provider' => ['required', 'string', Rule::in(['reverb', 'pusher'])],
            'use_env_config' => ['required', 'boolean'],
            'reverb' => ['nullable', 'array'],
            'reverb.app_id' => ['nullable', 'string', 'max:190'],
            'reverb.app_key' => ['nullable', 'string', 'max:190'],
            'reverb.app_secret' => ['nullable', 'string', 'max:1000'],
            'reverb.host' => ['nullable', 'string', 'max:190'],
            'reverb.port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'reverb.scheme' => ['nullable', 'string', Rule::in(['http', 'https'])],
            'pusher' => ['nullable', 'array'],
            'pusher.app_id' => ['nullable', 'string', 'max:190'],
            'pusher.app_key' => ['nullable', 'string', 'max:190'],
            'pusher.app_secret' => ['nullable', 'string', 'max:1000'],
            'pusher.cluster' => ['nullable', 'string', 'max:80'],
            'pusher.host' => ['nullable', 'string', 'max:190'],
            'pusher.port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'pusher.scheme' => ['nullable', 'string', Rule::in(['http', 'https'])],
        ]);

        return response()->json([
            'status' => true,
            'message' => 'Realtime settings saved successfully.',
            'data' => $realtime->update($validated),
        ]);
    }

    public function siteSettings(Request $request): JsonResponse
    {
        $settings = $this->frontendSettings->all($request->query('locale'));
        $etag = hash('sha256', json_encode(data_get($settings, '_cache_versions', [])));
        $response = response()->json($settings)
            ->setEtag($etag)
            ->header('Cache-Control', 'public, no-cache, must-revalidate');
        $response->isNotModified($request);

        return $response;
    }

    public function siteSettingsProtected(?string $key = null, $default = null, ?string $lang = null)
    {
        $lang = $lang ?? app()->getLocale();
        $cacheKey = "site_settings_protected_{$lang}";
        // Load all settings for this language (or default)
        $settings = Cache::rememberForever($cacheKey, function () use ($lang) {
            return SiteSetting::query()->whereIn('key', ['site_settings', 'branding_settings', 'theme_settings', 'seo_settings', 'social_settings', 'media_settings', 'finance_settings', 'default_language'])
                ->where(function ($q) use ($lang) {
                    $q->where('lang', $lang)
                        ->orWhereNull('lang'); // fallback
                })
                ->get()
                ->groupBy('key')
                ->map(function ($items) use ($lang) {
                    // Prefer specific lang value, fallback to default
                    $langItem = $items->firstWhere('lang', $lang);

                    return $langItem ? $langItem->value : $items->first()->value;
                })
                ->toArray();
        });

        // If no key, return all settings
        if (! $key) {
            return $this->frontendSettings->enrich($settings);
        }

        // Return nested value using Arr::get for arrays
        return Arr::get($settings, $key, $default);
    }

    private function generalSettings(): array
    {
        $settings = site_settings('site_settings', [], null, true);
        $defaultLanguage = Language::query()
            ->where('status', true)
            ->where('is_default', true)
            ->value('code')
            ?: site_settings('default_language', 'en', null, true);
        $baseCurrency = Currency::query()
            ->where('is_base', true)
            ->value('code');

        $generalSettings = array_replace([
            'site_url' => config('app.url'),
            'site_name' => config('app.name'),
            'site_tagline' => '',
            'company_legal_name' => '',
            'business_registration_number' => '',
            'tax_id' => '',
            'contact_email' => '',
            'support_email' => '',
            'sales_email' => '',
            'phone' => '',
            'whatsapp_number' => '',
            'emergency_contact_number' => '',
            'office_address' => '',
            'business_timezone' => 'UTC',
            ...BusinessHours::defaults(),
            'currency' => $baseCurrency ?: '',
            'default_country' => 'BD',
            'default_language' => $defaultLanguage ?: 'en',
            'date_format' => 'M d, Y',
            'time_format' => 'h:i A',
            'compact_mode' => false,
            'show_address_hints' => true,
        ], is_array($settings) ? $settings : []);

        $generalSettings['default_language'] = $defaultLanguage ?: 'en';

        return $generalSettings;
    }

    private function brandingSettings(): array
    {
        $settings = site_settings('branding_settings', [], null, true);

        return array_replace([
            'main_logo' => '',
            'admin_logo' => '',
            // Light logo for the dark admin sidebar; the sidebar falls back to admin_logo on a white plate.
            'admin_sidebar_logo' => '',
            'invoice_logo' => '',
            'email_logo' => '',
            'favicon' => '',
            'app_icon' => '',
        ], is_array($settings) ? $settings : []);
    }

    private function themeSettings(): array
    {
        $settings = site_settings('theme_settings', [], null, true);

        return array_replace([
            'active_theme' => 'default',
            ...self::THEME_STYLE_DEFAULTS,
            // Until the admin saves their own, Customize shows the active theme's real brand colors.
        ], app(ThemeRegistryService::class)->styleDefaults(ActiveTheme::key()), is_array($settings) ? $settings : []);
    }

    private function seoSettings(): array
    {
        $settings = site_settings('seo_settings', [], null, true);

        $settings = is_array($settings) ? Arr::except($settings, ['_sitemap']) : [];

        return array_replace([
            'default_meta_title' => '',
            'default_meta_description' => '',
            'default_keywords' => '',
            'default_og_title' => '',
            'default_og_description' => '',
            'default_og_image' => '',
            'twitter_card' => 'summary_large_image',
            'robots' => 'index,follow',
            'canonical_base_url' => config('app.url'),
            'enable_sitemap' => true,
            'robots_txt' => "User-agent: *\nAllow: /",
            'structured_data' => null,
        ], $settings);
    }

    private function seoOnlySettings(?array $settings = null): array
    {
        return Arr::only($settings ?? $this->seoSettings(), [
            'default_meta_title',
            'default_meta_description',
            'default_keywords',
            'default_og_title',
            'default_og_description',
            'default_og_image',
            'twitter_card',
            'robots',
            'canonical_base_url',
            'structured_data',
        ]);
    }

    private function sitemapSettings(?array $settings = null): array
    {
        return Arr::only($settings ?? $this->seoSettings(), [
            'enable_sitemap',
            'robots_txt',
        ]);
    }

    private function sitemapSettingsWithInfo(?array $settings = null): array
    {
        return array_replace($this->sitemapSettings($settings), [
            '_sitemap' => [
                'index_url' => url('/sitemap.xml'),
                'child_folder_url' => url('/sitemaps'),
                'chunk_size' => (int) config('sitemap.chunk_size', 1000),
                'cache_ttl' => (int) config('sitemap.cache_ttl', 3600),
            ],
        ]);
    }

    private function normalizeRobotsTxt(?string $content): string
    {
        $content = trim(str_replace(["\r\n", "\r"], "\n", (string) $content));

        return $content !== '' ? $content : "User-agent: *\nAllow: /";
    }

    private function syncRobotsTxtFile(string $content): void
    {
        $written = File::put(
            public_path('robots.txt'),
            $this->robotsTxtWithSitemap($content).PHP_EOL,
            true
        );

        if ($written === false) {
            throw new RuntimeException('Unable to update robots.txt file.');
        }
    }

    private function robotsTxtWithSitemap(string $content): string
    {
        $content = $this->normalizeRobotsTxt($content);

        if (preg_match('/^Sitemap:/mi', $content)) {
            return $content;
        }

        return $content."\nSitemap: ".url('/sitemap.xml');
    }
}
