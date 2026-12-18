<?php

namespace App\Services\Queue;

use App\Jobs\AutoTranslateLanguageTranslations;
use App\Jobs\CreateBackupJob;
use App\Jobs\SendContactFormSubmissionEmail;
use App\Jobs\SendNotificationDeliveryJob;
use App\Jobs\TestQueueJob;
use App\Models\InstalledPackage;
use App\Models\QueueFeatureSetting;
use App\Models\QueueGlobalSetting;
use App\Models\QueueScheduleSetting;
use App\Services\Modules\ModuleDiscoveryService;
use App\Services\Packages\PackageStatusService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

class QueueSettingsService
{
    public const CONNECTIONS = ['database', 'redis', 'sqs', 'sync'];

    public const PRIORITIES = ['high', 'default', 'low', 'custom'];

    public function __construct(
        protected QueueSettingsCacheService $cache,
        protected ModuleDiscoveryService $modules,
        protected QueueConnectionService $connections,
    ) {}

    public function global(): QueueGlobalSetting
    {
        return QueueGlobalSetting::current();
    }

    public function updateGlobal(array $data, bool $ensureConnectionAvailable = false): QueueGlobalSetting
    {
        $setting = QueueGlobalSetting::current();
        $connection = $this->validateConnection($data['default_connection'] ?? $setting->default_connection);

        if ($ensureConnectionAvailable) {
            $this->connections->ensureAvailable($connection);
        }

        $data['is_enabled'] = true;
        $data['default_connection'] = $connection;
        $data['async_enabled'] = $connection !== 'sync';
        $data['default_queue'] = $this->sanitizeQueueName($data['default_queue'] ?? $setting->default_queue);
        $data['priority_order'] = $this->sanitizePriorityOrder($data['priority_order'] ?? $setting->priority_order);
        $setting->update($data);
        $this->cache->clear();
        config(['queue.default' => $connection]);

        try {
            Artisan::call('queue:restart');
        } catch (Throwable $exception) {
            report($exception);
        }

        return $setting->refresh();
    }

    public function upsertFeature(array $data, ?QueueFeatureSetting $setting = null): QueueFeatureSetting
    {
        $data['feature_key'] = Str::slug($data['feature_key'], '_');
        $data['is_enabled'] = true;
        $data['run_async'] = true;
        $data['queue_connection'] = null;
        $data['queue_name'] = $this->sanitizeQueueName($data['queue_name'] ?? 'default');

        if (! in_array($data['priority'] ?? 'default', self::PRIORITIES, true)) {
            $data['priority'] = 'default';
        }

        $setting ??= QueueFeatureSetting::withTrashed()
            ->where('feature_key', $data['feature_key'])
            ->when(! empty($data['job_class']), fn ($query) => $query->orWhere('job_class', $data['job_class']))
            ->first();

        $setting ??= new QueueFeatureSetting;

        if (method_exists($setting, 'trashed') && $setting->trashed()) {
            $setting->restore();
        }

        $setting->fill($data)->save();
        $this->cache->clear();

        return $setting->refresh();
    }

    public function resetDefaults(): void
    {
        DB::transaction(function (): void {
            $this->updateGlobal([
                'is_enabled' => true,
                'default_connection' => config('queue.default', 'database'),
                'default_queue' => 'default',
                'async_enabled' => true,
                'default_tries' => 3,
                'default_timeout' => 120,
                'default_delay_seconds' => 0,
                'priority_order' => ['high', 'default', 'bulk', 'low'],
            ]);

            $featureIds = [];

            foreach ($this->defaultFeatures() as $feature) {
                $featureIds[] = $this->upsertFeature($feature)->id;
            }

            QueueFeatureSetting::query()
                ->whereNull('module_slug')
                ->when(
                    $featureIds !== [],
                    fn ($query) => $query->whereNotIn('id', $featureIds),
                    fn ($query) => $query->whereNotNull('id')
                )
                ->delete();

            foreach ($this->defaultSchedules() as $schedule) {
                QueueScheduleSetting::withTrashed()->updateOrCreate(
                    ['command_name' => $schedule['command_name']],
                    array_merge($schedule, ['deleted_at' => null])
                );
            }
        });

        $this->cache->clear();
    }

    public function defaultFeatures(): array
    {
        return collect($this->discoverJobs())
            ->filter(fn (array $job) => $job['is_queueable'])
            ->map(fn (array $job) => [
                'feature_key' => $job['feature_key'],
                'feature_name' => $job['feature_name'],
                'module_slug' => $job['module_slug'] ?? null,
                'job_class' => $job['job_class'],
                'is_enabled' => true,
                'run_async' => true,
                'queue_connection' => null,
                'queue_name' => $job['recommended_queue'] ?: 'default',
                'priority' => $job['recommended_priority'] ?: 'default',
                'tries' => $job['tries'],
                'timeout' => $job['timeout'],
                'delay_seconds' => 0,
                'max_exceptions' => null,
                'backoff_seconds' => null,
                'notes' => null,
            ])
            ->values()
            ->all();
    }

    /**
     * Register every queueable core and enabled-module job with its recommended
     * defaults. Existing administrator overrides are deliberately preserved.
     */
    public function syncDiscoveredFeatures(): void
    {
        $changed = false;

        DB::transaction(function () use (&$changed): void {
            foreach ($this->defaultFeatures() as $feature) {
                $setting = QueueFeatureSetting::withTrashed()
                    ->where(function ($query) use ($feature): void {
                        $query->where('feature_key', $feature['feature_key'])
                            ->orWhere('job_class', $feature['job_class']);
                    })
                    ->first();

                if ($setting) {
                    if ($setting->trashed()) {
                        $setting->restore();
                        $changed = true;
                    }

                    // Code owns job identity; administrators own delivery overrides.
                    $setting->forceFill([
                        'feature_key' => $feature['feature_key'],
                        'feature_name' => $feature['feature_name'],
                        'module_slug' => $feature['module_slug'],
                        'job_class' => $feature['job_class'],
                        'is_enabled' => true,
                        'run_async' => true,
                    ]);

                    if ($setting->isDirty()) {
                        $setting->save();
                        $changed = true;
                    }

                    continue;
                }

                QueueFeatureSetting::query()->create($feature);
                $changed = true;
            }
        });

        if ($changed) {
            $this->cache->clear();
        }
    }

    public function discoverJobs(): array
    {
        return collect($this->discoverCoreJobs())
            ->merge($this->discoverEnabledModuleJobs())
            ->reject(fn (array $job) => $job['feature_key'] === 'test_job')
            ->unique('feature_key')
            ->sortBy('job_name')
            ->values()
            ->all();
    }

    public function syncModuleFeatures(string $moduleSlug): void
    {
        $manifest = $this->modules->manifest($moduleSlug);
        $registeredKeys = [];

        foreach ($this->moduleQueueFeatures($manifest) as $feature) {
            $registeredKeys[] = $feature['feature_key'];
            $existing = QueueFeatureSetting::withTrashed()
                ->where(function ($query) use ($feature): void {
                    $query->where('feature_key', $feature['feature_key'])
                        ->orWhere('job_class', $feature['job_class']);
                })
                ->first();

            if ($existing) {
                if ($existing->trashed()) {
                    $existing->restore();
                }

                $existing->forceFill([
                    'feature_key' => $feature['feature_key'],
                    'feature_name' => $feature['feature_name'],
                    'job_class' => $feature['job_class'],
                    'module_slug' => $manifest['slug'],
                    'is_enabled' => true,
                    'run_async' => true,
                ])->save();

                continue;
            }

            $this->upsertFeature($feature);
        }

        QueueFeatureSetting::query()
            ->where('module_slug', $manifest['slug'])
            ->when(
                $registeredKeys !== [],
                fn ($query) => $query->whereNotIn('feature_key', $registeredKeys),
                fn ($query) => $query->whereNotNull('id')
            )
            ->delete();

        $this->cache->clear();
    }

    protected function discoverCoreJobs(): array
    {
        $jobPath = app_path('Jobs');

        if (! File::isDirectory($jobPath)) {
            return [];
        }

        return collect(File::allFiles($jobPath))
            ->filter(fn ($file) => $file->getExtension() === 'php')
            ->map(function ($file): ?array {
                $relativePath = str_replace(['/', '.php'], ['\\', ''], $file->getRelativePathname());
                $class = 'App\\Jobs\\'.$relativePath;

                if (! class_exists($class)) {
                    return null;
                }

                $reflection = new \ReflectionClass($class);

                if ($reflection->isAbstract()) {
                    return null;
                }

                $shortName = $reflection->getShortName();
                $baseName = Str::of($shortName)->replaceEnd('Job', '')->toString();
                $featureKey = $this->jobClassFeatureKey($class);

                return [
                    'job_class' => $class,
                    'job_name' => $shortName,
                    'feature_key' => $featureKey,
                    'feature_name' => Str::headline($baseName),
                    'is_queueable' => $reflection->implementsInterface(ShouldQueue::class),
                    'tries' => $reflection->hasProperty('tries') ? $reflection->getDefaultProperties()['tries'] ?? null : null,
                    'timeout' => $reflection->hasProperty('timeout') ? $reflection->getDefaultProperties()['timeout'] ?? null : null,
                    'recommended_queue' => $this->recommendedQueueForJob($class, $featureKey),
                    'recommended_priority' => $this->recommendedPriorityForJob($class, $featureKey),
                ];
            })
            ->filter()
            ->sortBy('job_name')
            ->values()
            ->all();
    }

    protected function discoverEnabledModuleJobs(): array
    {
        $enabledSlugs = collect(
            app(PackageStatusService::class)->enabledSlugs(InstalledPackage::TYPE_MODULE)
        );

        return $enabledSlugs
            ->flatMap(function (string $slug): array {
                try {
                    return $this->moduleQueueFeatures($this->modules->manifest($slug));
                } catch (RuntimeException) {
                    return [];
                }
            })
            ->map(fn (array $feature) => [
                'job_class' => $feature['job_class'],
                'job_name' => class_basename($feature['job_class']),
                'feature_key' => $feature['feature_key'],
                'feature_name' => $feature['feature_name'],
                'module_slug' => $feature['module_slug'],
                'is_queueable' => true,
                'tries' => $feature['tries'],
                'timeout' => $feature['timeout'],
                'recommended_queue' => $feature['queue_name'],
                'recommended_priority' => $feature['priority'],
            ])
            ->all();
    }

    protected function moduleQueueFeatures(array $manifest): array
    {
        return collect($manifest['queue_features'] ?? [])
            ->filter(fn ($feature) => is_array($feature) && ! empty($feature['feature_key']) && ! empty($feature['job_class']))
            ->map(function (array $feature) use ($manifest): array {
                $featureKey = Str::slug((string) $feature['feature_key'], '_');

                return [
                    'feature_key' => $featureKey,
                    'feature_name' => (string) ($feature['feature_name'] ?? Str::headline($featureKey)),
                    'module_slug' => $manifest['slug'],
                    'job_class' => (string) $feature['job_class'],
                    'is_enabled' => true,
                    'run_async' => true,
                    'queue_connection' => null,
                    'queue_name' => $this->sanitizeQueueName($feature['queue_name'] ?? 'default'),
                    'priority' => in_array($feature['priority'] ?? 'default', self::PRIORITIES, true) ? $feature['priority'] : 'default',
                    'tries' => $feature['tries'] ?? null,
                    'timeout' => $feature['timeout'] ?? null,
                    'delay_seconds' => $feature['delay_seconds'] ?? 0,
                    'max_exceptions' => $feature['max_exceptions'] ?? null,
                    'backoff_seconds' => $feature['backoff_seconds'] ?? null,
                    'notes' => $feature['notes'] ?? null,
                ];
            })
            ->values()
            ->all();
    }

    public function jobClassFeatureKey(string $class): string
    {
        $shortName = class_basename($class);
        $baseName = Str::of($shortName)->replaceEnd('Job', '')->snake()->toString();

        return match ($class) {
            CreateBackupJob::class => 'backups',
            AutoTranslateLanguageTranslations::class => 'translations',
            SendNotificationDeliveryJob::class => 'notification_delivery',
            SendContactFormSubmissionEmail::class => 'contact_form_email',
            TestQueueJob::class => 'test_job',
            'Modules\\Marketing\\Jobs\\DispatchMarketingCampaign' => 'marketing_campaign',
            'Modules\\Conversations\\Jobs\\SendMessageJob' => 'conversation_messages',
            'Modules\\Conversations\\Jobs\\ProcessWebhookEventJob' => 'conversation_webhooks',
            default => $baseName,
        };
    }

    protected function recommendedQueueForJob(string $class, string $featureKey): string
    {
        return match ($featureKey) {
            'conversation_messages', 'conversation_webhooks', 'notification_delivery' => 'high',
            'marketing_campaign' => 'bulk',
            'backups', 'translations', 'reports', 'imports', 'exports', 'image_optimization', 'search_indexing' => 'low',
            default => 'default',
        };
    }

    protected function recommendedPriorityForJob(string $class, string $featureKey): string
    {
        return match ($this->recommendedQueueForJob($class, $featureKey)) {
            'high' => 'high',
            'bulk' => 'custom',
            'low' => 'low',
            default => 'default',
        };
    }

    public function defaultSchedules(): array
    {
        return [
            ['command_name' => 'queue:prune-failed', 'is_enabled' => true, 'frequency' => 'daily', 'timezone' => business_timezone()],
            ['command_name' => 'queue:prune-logs', 'is_enabled' => true, 'frequency' => 'daily', 'timezone' => business_timezone()],
        ];
    }

    public function sanitizeQueueName(?string $queue): string
    {
        $queue = trim((string) $queue);

        if ($queue === '' || ! preg_match('/^[A-Za-z0-9_.:-]+$/', $queue)) {
            return QueueGlobalSetting::current()->default_queue ?: 'default';
        }

        return Str::limit($queue, 120, '');
    }

    public function sanitizePriorityOrder(mixed $order): array
    {
        $values = is_array($order) ? $order : explode(',', (string) $order);
        $queues = collect($values)
            ->map(fn ($queue) => $this->sanitizeQueueName((string) $queue))
            ->unique()
            ->values()
            ->all();

        return $queues ?: ['high', 'default', 'bulk', 'low'];
    }

    public function validateConnection(string $connection): string
    {
        if (! in_array($connection, self::CONNECTIONS, true)) {
            throw new RuntimeException('Invalid queue connection.');
        }

        return $connection;
    }
}
