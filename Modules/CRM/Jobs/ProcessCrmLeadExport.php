<?php

namespace Modules\CRM\Jobs;

use App\Models\ImportExportOperation;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Storage;
use Modules\CRM\Services\CrmLeadImportExportService;
use Throwable;

class ProcessCrmLeadExport implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public array $backoff = [10, 30];

    public int $timeout = 3600;

    public bool $failOnTimeout = true;

    public string $expectedProcessingDriver;

    public function __construct(public readonly int $operationId, string $expectedProcessingDriver = 'queue')
    {
        $this->expectedProcessingDriver = $expectedProcessingDriver;
    }

    public function handle(CrmLeadImportExportService $service): void
    {
        $operation = ImportExportOperation::query()->findOrFail($this->operationId);
        if (in_array($operation->status, [ImportExportOperation::STATUS_COMPLETED, ImportExportOperation::STATUS_FAILED], true)
            || $operation->processing_driver !== $this->expectedProcessingDriver) {
            return;
        }
        if ($operation->status === ImportExportOperation::STATUS_QUEUED) {
            $claimed = ImportExportOperation::query()->whereKey($operation->id)
                ->where('status', ImportExportOperation::STATUS_QUEUED)
                ->where('processing_driver', $this->expectedProcessingDriver)
                ->update(['status' => ImportExportOperation::STATUS_PROCESSING, 'started_at' => $operation->started_at ?? now(), 'error_message' => null]);
            if ($claimed !== 1) {
                return;
            }
            $operation->refresh();
        } elseif ($operation->status !== ImportExportOperation::STATUS_PROCESSING) {
            return;
        }

        $format = $operation->format ?: 'xlsx';
        $path = "exports/crm-leads/leads-{$operation->id}.{$format}";
        $operation->update(['output_path' => $path, 'error_message' => null]);
        $service->storeExport($operation->options ?? [], $path, (string) config('import-export.storage_disk', 'local'), $operation->creator);
        $operation->update(['status' => ImportExportOperation::STATUS_COMPLETED, 'completed_at' => now()]);
    }

    public function failed(?Throwable $exception): void
    {
        $operation = ImportExportOperation::query()->find($this->operationId);
        if (! $operation) {
            return;
        }
        if ($operation->output_path) {
            Storage::disk((string) config('import-export.storage_disk', 'local'))->delete($operation->output_path);
        }
        $operation->update(['status' => ImportExportOperation::STATUS_FAILED, 'error_message' => 'Lead export failed. Please try again.', 'completed_at' => now()]);
    }
}
