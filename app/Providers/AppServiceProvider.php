<?php

namespace App\Providers;

use App\Contracts\Currency\CurrencyPriceProvider;
use App\Contracts\Discounts\BenefitCalculator;
use App\Contracts\Inbox\InboxProvider;
use App\Contracts\Inbox\WorkspaceContext;
use App\Contracts\Integrations\LeadGateway;
use App\Inbox\Providers\EnquiryInboxProvider;
use App\Listeners\Queue\LogJobFailed;
use App\Listeners\Queue\LogJobProcessed;
use App\Listeners\Queue\LogJobProcessing;
use App\Listeners\Queue\RecordQueueWorkerHeartbeat;
use App\Mail\Transport\ProviderApiTransport;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\Proposal;
use App\Models\ProposalItem;
use App\Models\Quotation;
use App\Models\QuotationItem;
use App\PackageManager\Services\PackageServiceProviderLoader;
use App\Services\Communication\CommunicationProviderRegistry;
use App\Services\Currency\CurrencyManager;
use App\Services\CurrencyRateApiService;
use App\Services\CustomerPortalSettingsService;
use App\Services\Discounts\Calculators\FixedDiscountCalculator;
use App\Services\Discounts\Calculators\FreeShippingCalculator;
use App\Services\Discounts\Calculators\PercentageDiscountCalculator;
use App\Services\Discounts\DiscountEngine;
use App\Services\Inbox\DefaultWorkspaceContext;
use App\Services\Inbox\InboxProviderRegistry;
use App\Services\Installation\GoFlyInstallationSetup;
use App\Services\Installation\ProjectInstallationSetup;
use App\Services\Integrations\NullLeadGateway;
use App\Services\Modules\ModuleOptionService;
use App\Services\Packages\PackageStatusService;
use App\Services\Queue\QueueFallbackService;
use App\Services\Queue\QueueSettingsCacheService;
use App\Services\RealtimeSettingsService;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Relations\Relation;
use Illuminate\Http\Request;
use Illuminate\Mail\MailManager;
use Illuminate\Queue\Events\JobExceptionOccurred;
use Illuminate\Queue\Events\JobFailed;
use Illuminate\Queue\Events\JobProcessed;
use Illuminate\Queue\Events\JobProcessing;
use Illuminate\Queue\Events\Looping;
use Illuminate\Queue\Events\WorkerStopping;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Throwable;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->mergeConfigFrom(config_path('sitemap.php'), 'sitemap');
        $this->mergeConfigFrom(config_path('inbox.php'), 'inbox');
        $this->app->singleton(WorkspaceContext::class, DefaultWorkspaceContext::class);
        $this->app->singleton(QueueFallbackService::class);
        $this->app->tag([EnquiryInboxProvider::class], InboxProvider::TAG);
        $this->app->singleton(
            InboxProviderRegistry::class,
            fn ($app): InboxProviderRegistry => new InboxProviderRegistry($app->tagged(InboxProvider::TAG)),
        );
        $this->app->scoped(ModuleOptionService::class);
        $this->app->scoped(PackageStatusService::class);
        $this->app->scoped(CustomerPortalSettingsService::class);
        $this->app->singleton(LeadGateway::class, NullLeadGateway::class);
        $this->app->bind(ProjectInstallationSetup::class, GoFlyInstallationSetup::class);
        $this->app->singleton(
            CurrencyManager::class,
            fn ($app): CurrencyManager => new CurrencyManager($app->tagged(CurrencyPriceProvider::TAG)),
        );
        $this->app->tag([
            FixedDiscountCalculator::class,
            PercentageDiscountCalculator::class,
            FreeShippingCalculator::class,
        ], BenefitCalculator::TAG);
        $this->app->singleton(
            DiscountEngine::class,
            fn ($app): DiscountEngine => new DiscountEngine($app->tagged(BenefitCalculator::TAG)),
        );
        $this->app->singleton(CommunicationProviderRegistry::class);
        // Email accounts on API providers (Mailgun, Postmark, Resend, ...) send through this transport.
        $this->callAfterResolving('mail.manager', function (MailManager $mail): void {
            $mail->extend(ProviderApiTransport::NAME, fn (array $config): ProviderApiTransport => new ProviderApiTransport(
                $this->app->make(CommunicationProviderRegistry::class)->email((string) $config['provider']),
                (array) ($config['config'] ?? []),
            ));
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Relation::morphMap([
            'customer' => Customer::class,
            'invoice' => Invoice::class,
            Proposal::MORPH_CLASS => Proposal::class,
            ProposalItem::MORPH_CLASS => ProposalItem::class,
            Quotation::MORPH_CLASS => Quotation::class,
            QuotationItem::MORPH_CLASS => QuotationItem::class,
        ]);

        $this->configureHttpCaBundle();
        $this->configureScheduleTimezone();
        $this->configureRuntimeQueueConnection();
        $this->app->make(PackageServiceProviderLoader::class)->registerEnabledProviders();
        $this->configureRealtimeBroadcasting();
        $this->configureRateLimiting();
        $this->refreshOverdueCurrencyRates();
        $this->app->terminating(fn () => $this->app->make(QueueFallbackService::class)->finishRequest());

        Event::listen(JobProcessing::class, LogJobProcessing::class);
        Event::listen(JobProcessed::class, LogJobProcessed::class);
        Event::listen(JobFailed::class, LogJobFailed::class);
        Event::listen(JobExceptionOccurred::class, LogJobFailed::class);
        Event::listen(Looping::class, RecordQueueWorkerHeartbeat::class);
        Event::listen(WorkerStopping::class, [RecordQueueWorkerHeartbeat::class, 'stopping']);
    }

    /**
     * Servers whose PHP has no usable CA store (or sit behind HTTPS inspection) can point outbound requests at one.
     */
    private function configureHttpCaBundle(): void
    {
        $caBundle = config('services.http.ca_bundle');

        if (is_string($caBundle) && is_file($caBundle)) {
            Http::globalOptions(['verify' => $caBundle]);
        }
    }

    /** After the response is sent, so visitors never wait on the exchange rate provider. */
    private function refreshOverdueCurrencyRates(): void
    {
        if ($this->app->runningInConsole()) {
            return;
        }

        $this->app->terminating(function (): void {
            try {
                $this->app->make(CurrencyRateApiService::class)->syncIfOverdue();
            } catch (Throwable) {
                // Never let a rate refresh break a request.
            }
        });
    }

    private function configureScheduleTimezone(): void
    {
        try {
            config(['app.schedule_timezone' => business_timezone()]);
        } catch (Throwable $exception) {
            Log::debug('Business timezone is unavailable; scheduler will use UTC.', [
                'error' => $exception->getMessage(),
            ]);
        }
    }

    private function configureRuntimeQueueConnection(): void
    {
        try {
            $settings = $this->app->make(QueueSettingsCacheService::class)->remember();
            $connection = data_get($settings, 'global.default_connection');

            if (is_string($connection) && config("queue.connections.{$connection}") !== null) {
                config(['queue.default' => $connection]);
            }
        } catch (Throwable $exception) {
            Log::debug('Database queue setting is unavailable; using the server fallback.', [
                'connection' => config('queue.default'),
                'error' => $exception->getMessage(),
            ]);
        }
    }

    private function configureRateLimiting(): void
    {
        RateLimiter::for('installer-activation', function (Request $request): Limit {
            return Limit::perMinute(5)
                ->by('installer-activation|'.$request->ip())
                ->response(function (Request $request, array $headers) {
                    $retryAfter = max(1, (int) ($headers['Retry-After'] ?? 60));

                    $request->session()->put(
                        'installer_rate_limited_until',
                        now()->addSeconds($retryAfter)->timestamp,
                    );

                    return redirect()
                        ->route('install.show', ['step' => 'authority'])
                        ->withInput($request->except('access_code'))
                        ->withHeaders($headers);
                });
        });

        RateLimiter::for('customer-login', function (Request $request): Limit {
            $settings = $this->app->make(CustomerPortalSettingsService::class);
            $identifier = strtolower(trim((string) (
                $request->input('identifier') ?: $request->input('email')
            )));
            $key = 'customer-login|'.$identifier.'|'.$request->ip();

            return Limit::perMinutes(
                $settings->loginDecayMinutes(),
                $settings->loginMaxAttempts(),
            )->by($key);
        });

        RateLimiter::for('contact-form', function (Request $request): array {
            $tokenHash = hash('sha256', (string) $request->input('token'));
            $response = fn () => response()->json([
                'success' => false,
                'message' => 'Too many attempts. Please wait a moment and try again.',
            ], 429);

            return [
                Limit::perMinute(10)->by('contact-form-ip|'.$request->ip())->response($response),
                Limit::perMinute(5)->by('contact-form-token|'.$request->ip().'|'.$tokenHash)->response($response),
            ];
        });
    }

    private function configureRealtimeBroadcasting(): void
    {
        try {
            $this->app->make(RealtimeSettingsService::class)->configureBroadcasting();
        } catch (Throwable $exception) {
            Log::warning('Realtime broadcasting configuration failed during boot.', [
                'error' => $exception->getMessage(),
            ]);
        }
    }
}
