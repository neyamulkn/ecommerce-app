<?php

namespace App\Jobs;

use App\Models\ImportExportOperation;
use App\Services\CustomerImportExportService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Storage;
use Throwable;

class ProcessCustomerImport implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public array $backoff = [10, 30];

    public int $timeout = 3600;

    public bool $failOnTimeout = true;

    public function __construct(public readonly int $operationId) {}

    public function handle(CustomerImportExportService $service): void
    {
        do {
            $operation = $service->processOperationBatch($this->operationId, 4);
        } while (! in_array($operation->status, [
            ImportExportOperation::STATUS_COMPLETED,
            ImportExportOperation::STATUS_FAILED,
        ], true));
    }

    public function failed(?Throwable $exception): void
    {
        $operation = ImportExportOperation::query()->find($this->operationId);
        if (! $operation) {
            return;
        }

        $disk = Storage::disk((string) config('import-export.storage_disk', 'local'));
        $stageDirectory = data_get($operation->options, 'stage_directory');
        if (is_string($stageDirectory)) {
            $disk->deleteDirectory($stageDirectory);
        }
        if ($operation->input_path) {
            $disk->delete($operation->input_path);
        }

        $operation->update([
            'status' => ImportExportOperation::STATUS_FAILED,
            'error_message' => 'Customer import failed. Please review the file and try again.',
            'completed_at' => now(),
        ]);
    }
}
