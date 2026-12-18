<?php

namespace App\Services\Queue;

use App\Models\QueueProviderSetting;
use Illuminate\Support\Facades\Schema;
use RuntimeException;
use Throwable;

class QueueCredentialService
{
    public const PROVIDERS = ['database', 'redis', 'sqs', 'sync'];

    public function enabled(): bool
    {
        return (bool) env('QUEUE_ADMIN_CREDENTIAL_MANAGEMENT', false);
    }

    public function list(): array
    {
        return collect(self::PROVIDERS)->map(fn (string $provider) => $this->masked($provider))->values()->all();
    }

    public function update(string $provider, array $settings, array $secrets = []): QueueProviderSetting
    {
        if (! $this->enabled()) {
            throw new RuntimeException('Queue credential management is disabled.');
        }

        if (! in_array($provider, self::PROVIDERS, true)) {
            throw new RuntimeException('Invalid queue provider.');
        }

        $model = QueueProviderSetting::firstOrNew(['provider' => $provider]);
        $model->settings = $settings;
        $model->is_enabled = (bool) ($settings['is_enabled'] ?? true);

        foreach ($secrets as $key => $value) {
            $model->setSecret($key, $value);
        }

        $model->save();

        return $model->refresh();
    }

    public function test(string $provider): array
    {
        try {
            $message = match ($provider) {
                'database' => Schema::hasTable('jobs') && Schema::hasTable('failed_jobs') ? 'Database queue tables exist.' : 'jobs or failed_jobs table is missing.',
                'redis' => $this->testRedis(),
                'sqs' => config('queue.connections.sqs.key') ? 'SQS config exists. Network queue call was not performed from admin.' : 'SQS key is missing.',
                'sync' => 'Sync provider is available.',
                default => 'Invalid provider.',
            };

            $status = str_contains($message, 'missing') ? 'warning' : 'success';
        } catch (Throwable $exception) {
            $status = 'failed';
            $message = $exception->getMessage();
        }

        QueueProviderSetting::query()->where('provider', $provider)->update([
            'last_tested_at' => now(),
            'last_test_status' => $status,
            'last_test_message' => $message,
        ]);

        return compact('status', 'message');
    }

    protected function masked(string $provider): array
    {
        $model = QueueProviderSetting::firstOrCreate(['provider' => $provider], ['settings' => [], 'encrypted_settings' => []]);

        return [
            'provider' => $provider,
            'is_enabled' => $model->is_enabled,
            'settings' => $model->settings ?: [],
            'secrets' => collect($model->encrypted_settings ?: [])->map(fn () => '********')->all(),
            'last_tested_at' => $model->last_tested_at,
            'last_test_status' => $model->last_test_status,
            'last_test_message' => $model->last_test_message,
            'management_enabled' => $this->enabled(),
        ];
    }

    protected function testRedis(): string
    {
        app('redis')->connection()->ping();

        return 'Redis responded successfully.';
    }
}
