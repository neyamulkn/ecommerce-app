<?php

namespace App\Services\ImportExport;

use App\Jobs\ProcessCustomerExport;
use App\Jobs\ProcessCustomerImport;
use App\Models\ImportExportOperation;
use App\Services\Queue\QueueAvailabilityService;
use Throwable;

/**
 * Runs import/export operations on the queue or inline. Modules pass their own
 * job class to startExport(), continueExportSynchronously() and startImport().
 */
class ImportExportProcessingManager
{
    public function __construct(private readonly QueueAvailabilityService $queueAvailability) {}

    public function startCustomerExport(ImportExportOperation $operation): ImportExportOperation
    {
        return $this->startExport($operation, ProcessCustomerExport::class);
    }

    public function startExport(ImportExportOperation $operation, string $jobClass): ImportExportOperation
    {
        $queue = (string) config('import-export.export_queue_name', 'default');

        if ($this->resolveDriver($queue) === 'queue') {
            $operation->update(['processing_driver' => 'queue', 'status' => ImportExportOperation::STATUS_QUEUED]);
            try {
                $jobClass::dispatch($operation->id)
                    ->onQueue($queue);

                return $operation->refresh();
            } catch (Throwable $exception) {
                report($exception);
            }
        }

        $operation->update(['processing_driver' => 'sync', 'status' => ImportExportOperation::STATUS_PROCESSING]);
        $jobClass::dispatchSync($operation->id, 'sync');

        return $operation->refresh();
    }

    public function continueCustomerExportSynchronously(ImportExportOperation $operation): ImportExportOperation
    {
        return $this->continueExportSynchronously($operation, ProcessCustomerExport::class);
    }

    public function continueExportSynchronously(ImportExportOperation $operation, string $jobClass): ImportExportOperation
    {
        $claimed = ImportExportOperation::query()
            ->whereKey($operation->id)
            ->where('type', 'export')
            ->where('status', ImportExportOperation::STATUS_QUEUED)
            ->where('processing_driver', 'queue')
            ->update([
                'processing_driver' => 'sync',
                'status' => ImportExportOperation::STATUS_PROCESSING,
                'started_at' => $operation->started_at ?? now(),
                'error_message' => null,
            ]);

        if ($claimed === 1) {
            $jobClass::dispatchSync($operation->id, 'sync');
        }

        return $operation->refresh();
    }

    public function startCustomerImport(ImportExportOperation $operation): ImportExportOperation
    {
        return $this->startImport($operation, ProcessCustomerImport::class);
    }

    public function startImport(ImportExportOperation $operation, string $jobClass): ImportExportOperation
    {
        $queue = (string) config('import-export.import_queue_name', 'bulk');
        $driver = $this->resolveDriver($queue);
        $operation->update([
            'processing_driver' => $driver,
            'status' => $driver === 'queue'
                ? ImportExportOperation::STATUS_QUEUED
                : ImportExportOperation::STATUS_PROCESSING,
            'started_at' => $driver === 'browser' ? now() : null,
            'error_message' => null,
        ]);

        if ($driver === 'queue') {
            try {
                $jobClass::dispatch($operation->id)
                    ->onQueue($queue);
            } catch (Throwable $exception) {
                report($exception);
                $operation->update([
                    'processing_driver' => 'browser',
                    'status' => ImportExportOperation::STATUS_PROCESSING,
                    'started_at' => now(),
                ]);
            }
        }

        return $operation->refresh();
    }

    public function resolveDriver(?string $queue = null): string
    {
        $configured = (string) config('import-export.processing_mode', 'auto');
        if (in_array($configured, ['browser', 'queue'], true)) {
            return $configured;
        }

        $status = $this->queueAvailability->forQueue(
            $queue ?: (string) config('import-export.import_queue_name', 'bulk'),
        );

        return ($status['state'] ?? null) === 'ready' ? 'queue' : 'browser';
    }
}
