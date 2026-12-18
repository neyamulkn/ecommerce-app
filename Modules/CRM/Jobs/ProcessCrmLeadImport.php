<?php

namespace Modules\CRM\Jobs;

use App\Models\ImportExportOperation;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Storage;
use Modules\CRM\Services\CrmLeadImportExportService;
use Throwable;

class ProcessCrmLeadImport implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public array $backoff = [10, 30];

    public int $timeout = 3600;

    public bool $failOnTimeout = true;

    public function __construct(public readonly int $operationId) {}

    public function handle(CrmLeadImportExportService $service): void
    {
        do {
            $operation = $service->processOperationBatch($this->operationId, 4);
        } while (! in_array($operation->status, [ImportExportOperation::STATUS_COMPLETED, ImportExportOperation::STATUS_FAILED], true));
    }

    public function failed(?Throwable $exception): void
    {
        $operation = ImportExportOperation::query()->find($this->operationId);
        if (! $operation) {
            return;
        }
        $disk = Storage::disk((string) config('import-export.storage_disk', 'local'));
        if (is_string(data_get($operation->options, 'stage_directory'))) {
            $disk->deleteDirectory(data_get($operation->options, 'stage_directory'));
        }
        if ($operation->input_path) {
            $disk->delete($operation->input_path);
        }
        $operation->update(['status' => ImportExportOperation::STATUS_FAILED, 'error_message' => 'Lead import failed. Review the file and try again.', 'completed_at' => now()]);
    }
}
