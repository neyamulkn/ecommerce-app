<?php

namespace App\Services\Queue;

use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;
use Predis\Client;
use Throwable;

class QueueConnectionService
{
    public function options(): array
    {
        return [
            $this->databaseOption(),
            $this->redisOption(),
            $this->sqsOption(),
            [
                'key' => 'sync',
                'label' => 'Immediate — No worker required',
                'available' => true,
                'requires_worker' => false,
                'recommended' => false,
                'message' => 'Runs tasks inside the current request. Use only for development or temporary recovery.',
            ],
        ];
    }

    public function ensureAvailable(string $connection): void
    {
        $option = collect($this->options())->firstWhere('key', $connection);

        if (! $option || ! $option['available']) {
            throw ValidationException::withMessages([
                'default_connection' => $option['message'] ?? 'The selected processing method is unavailable.',
            ]);
        }
    }

    private function databaseOption(): array
    {
        $table = (string) config('queue.connections.database.table', 'jobs');
        $connection = config('queue.connections.database.connection');

        try {
            $available = $connection
                ? Schema::connection((string) $connection)->hasTable($table)
                : Schema::hasTable($table);
        } catch (Throwable) {
            $available = false;
        }

        return [
            'key' => 'database',
            'label' => 'Database',
            'available' => $available,
            'requires_worker' => true,
            'recommended' => true,
            'message' => $available
                ? 'Ready for most sites. Tasks are stored safely in the application database.'
                : 'The queue jobs table is unavailable. Ask the server administrator to run database migrations.',
        ];
    }

    private function redisOption(): array
    {
        $client = (string) config('database.redis.client', 'phpredis');
        $clientAvailable = $client === 'predis'
            ? class_exists(Client::class)
            : extension_loaded('redis');

        if (! $clientAvailable) {
            return [
                'key' => 'redis',
                'label' => 'Redis',
                'available' => false,
                'requires_worker' => true,
                'recommended' => false,
                'message' => $client === 'predis'
                    ? 'The Predis package is not installed on this server.'
                    : 'The PHP Redis extension is not installed on this server.',
            ];
        }

        $connection = (string) config('queue.connections.redis.connection', 'default');

        try {
            Redis::connection($connection)->command('ping');
            $available = true;
        } catch (Throwable) {
            $available = false;
        }

        return [
            'key' => 'redis',
            'label' => 'Redis',
            'available' => $available,
            'requires_worker' => true,
            'recommended' => false,
            'message' => $available
                ? 'Redis is connected and ready for high-volume background processing.'
                : 'Redis could not be reached. Ask the server administrator to verify the Redis service and environment configuration.',
        ];
    }

    private function sqsOption(): array
    {
        $prefix = (string) config('queue.connections.sqs.prefix', '');
        $queue = (string) config('queue.connections.sqs.queue', '');
        $available = $prefix !== ''
            && $queue !== ''
            && ! str_contains($prefix, 'your-account-id');

        return [
            'key' => 'sqs',
            'label' => 'Amazon SQS',
            'available' => $available,
            'requires_worker' => true,
            'recommended' => false,
            'message' => $available
                ? 'Amazon SQS settings are present. Use Test Setup to verify credentials and access.'
                : 'Amazon SQS is not configured in the server environment.',
        ];
    }
}
