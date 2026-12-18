<?php

namespace App\Console\Commands;

use App\Models\ImportExportOperation;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;

class PruneImportExportOperationsCommand extends Command
{
    protected $signature = 'import-export:prune';

    protected $description = 'Expire abandoned import/export operations and prune retained operations and files';

    public function handle(): int
    {
        $disk = Storage::disk((string) config('import-export.storage_disk', 'local'));
        $expired = 0;
        $filesRemoved = 0;
        $operationsRemoved = 0;

        ImportExportOperation::query()
            ->whereNotIn('status', [ImportExportOperation::STATUS_COMPLETED, ImportExportOperation::STATUS_FAILED])
            ->where('updated_at', '<', now()->subHours(max(1, (int) config('import-export.abandoned_operation_timeout_hours', 24))))
            ->chunkById(100, function ($operations) use ($disk, &$expired): void {
                foreach ($operations as $operation) {
                    $this->deleteWorkingFiles($disk, $operation);
                    $operation->update([
                        'status' => ImportExportOperation::STATUS_FAILED,
                        'error_message' => 'This import expired before it was completed. Start a new import.',
                        'completed_at' => now(),
                    ]);
                    $expired++;
                }
            });

        ImportExportOperation::query()
            ->whereIn('status', [ImportExportOperation::STATUS_COMPLETED, ImportExportOperation::STATUS_FAILED])
            ->where('completed_at', '<', now()->subDays(max(1, (int) config('import-export.completed_operation_retention_days', 7))))
            ->chunkById(100, function ($operations) use ($disk, &$filesRemoved, &$operationsRemoved): void {
                foreach ($operations as $operation) {
                    $this->deleteWorkingFiles($disk, $operation);
                    $options = $operation->options ?? [];
                    foreach ($options['reports'] ?? [] as $path) {
                        if (is_string($path) && $disk->delete($path)) {
                            $filesRemoved++;
                        }
                    }
                    if ($operation->output_path && $disk->delete($operation->output_path)) {
                        $filesRemoved++;
                    }
                    $operation->delete();
                    $operationsRemoved++;
                }
            });

        $this->info("Expired {$expired} abandoned operations, removed {$filesRemoved} files, and deleted {$operationsRemoved} retained operations.");

        return self::SUCCESS;
    }

    private function deleteWorkingFiles($disk, ImportExportOperation $operation): void
    {
        if ($operation->input_path) {
            $disk->delete($operation->input_path);
        }

        $stageDirectory = data_get($operation->options, 'stage_directory');
        if (is_string($stageDirectory)) {
            $disk->deleteDirectory($stageDirectory);
        }
    }
}
