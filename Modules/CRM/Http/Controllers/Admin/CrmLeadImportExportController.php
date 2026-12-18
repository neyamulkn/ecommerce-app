<?php

namespace Modules\CRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ImportExportOperation;
use App\Services\ImportExport\ImportExportProcessingManager;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Modules\CRM\Http\Requests\CrmLeadExportRequest;
use Modules\CRM\Http\Requests\CrmLeadImportRequest;
use Modules\CRM\Http\Requests\CrmLeadImportTemplateRequest;
use Modules\CRM\Jobs\ProcessCrmLeadExport;
use Modules\CRM\Jobs\ProcessCrmLeadImport;
use Modules\CRM\Services\CrmLeadImportExportService;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Throwable;

class CrmLeadImportExportController extends Controller
{
    private const RESOURCE = 'crm_leads';

    public function __construct(
        private readonly CrmLeadImportExportService $service,
        private readonly ImportExportProcessingManager $processing,
    ) {}

    public function meta(): JsonResponse
    {
        return ApiResponse::success($this->service->metadata());
    }

    public function template(CrmLeadImportTemplateRequest $request): BinaryFileResponse
    {
        return $this->service->template($request->validated('columns', []));
    }

    public function import(CrmLeadImportRequest $request): JsonResponse
    {
        $file = $request->file('file');
        $operation = ImportExportOperation::query()->create([
            'resource' => self::RESOURCE,
            'type' => 'import',
            'status' => ImportExportOperation::STATUS_PREPARING,
            'original_filename' => $file->getClientOriginalName(),
            'input_path' => $file->store('imports/crm-leads', (string) config('import-export.storage_disk', 'local')),
            'options' => [
                'duplicate_strategy' => $request->string('duplicate_strategy')->toString(),
                'mapping' => $request->validated('mapping', []),
            ],
            'created_by' => $request->user()?->id,
        ]);

        try {
            $preview = $this->service->prepareOperation($operation, $file, $request->validated('mapping', []));
            if ($preview['mapping_required']) {
                $this->removeOperationFiles($operation);
                $operation->delete();

                return ApiResponse::success([...$preview, 'requires_mapping' => true], 'Match the required columns to continue. Optional columns can be skipped.');
            }
            $operation->update(['status' => ImportExportOperation::STATUS_AWAITING_CONFIRMATION]);

            return ApiResponse::success([
                ...$this->operationData($operation->refresh()),
                ...$preview,
                'requires_confirmation' => true,
                'duplicate_strategy' => $request->string('duplicate_strategy')->toString(),
            ], 'Review the import before saving leads.');
        } catch (Throwable $exception) {
            $this->removeOperationFiles($operation);
            $operation->delete();
            throw $exception;
        }
    }

    public function confirm(Request $request, ImportExportOperation $operation): JsonResponse
    {
        $this->ensureAccess($request, $operation);
        abort_unless($operation->type === 'import' && $operation->status === ImportExportOperation::STATUS_AWAITING_CONFIRMATION, 409);

        return ApiResponse::success($this->operationData($this->processing->startImport($operation, ProcessCrmLeadImport::class)), 'Lead import started.', 202);
    }

    public function processBatch(Request $request, ImportExportOperation $operation): JsonResponse
    {
        $this->ensureAccess($request, $operation);
        abort_unless($operation->type === 'import' && $operation->processing_driver === 'browser' && $operation->status === ImportExportOperation::STATUS_PROCESSING, 409);

        return ApiResponse::success($this->operationData($this->service->processOperationBatch($operation->id)));
    }

    public function continueInBrowser(Request $request, ImportExportOperation $operation): JsonResponse
    {
        $this->ensureAccess($request, $operation);
        abort_unless($operation->type === 'import' && $operation->processing_driver === 'queue'
            && in_array($operation->status, [ImportExportOperation::STATUS_QUEUED, ImportExportOperation::STATUS_PROCESSING], true), 409);
        ImportExportOperation::query()->whereKey($operation->id)
            ->where('updated_at', '<=', now()->subSeconds(30))
            ->update(['processing_driver' => 'browser', 'status' => ImportExportOperation::STATUS_PROCESSING, 'started_at' => $operation->started_at ?? now()]);

        return ApiResponse::success($this->operationData($operation->refresh()));
    }

    public function export(CrmLeadExportRequest $request): JsonResponse
    {
        $operation = ImportExportOperation::query()->create([
            'resource' => self::RESOURCE,
            'type' => 'export',
            'status' => ImportExportOperation::STATUS_QUEUED,
            'format' => $request->validated('format'),
            'options' => $request->validated(),
            'created_by' => $request->user()?->id,
        ]);

        return ApiResponse::success(
            $this->operationData($this->processing->startExport($operation, ProcessCrmLeadExport::class)),
            'Lead export started.',
            202,
        );
    }

    public function show(Request $request, ImportExportOperation $operation): JsonResponse
    {
        $this->ensureAccess($request, $operation);

        return ApiResponse::success($this->operationData($operation));
    }

    public function activeImport(Request $request): JsonResponse
    {
        $operation = ImportExportOperation::query()->where('resource', self::RESOURCE)
            ->where('type', 'import')->where('created_by', $request->user()?->id)
            ->whereIn('status', [ImportExportOperation::STATUS_QUEUED, ImportExportOperation::STATUS_PROCESSING])
            ->latest()->first();

        return ApiResponse::success($operation ? $this->operationData($operation) : null);
    }

    public function continueExport(Request $request, ImportExportOperation $operation): JsonResponse
    {
        $this->ensureAccess($request, $operation);
        abort_unless($operation->type === 'export', 404);

        return ApiResponse::success($this->operationData($this->processing->continueExportSynchronously($operation, ProcessCrmLeadExport::class)));
    }

    public function download(Request $request, ImportExportOperation $operation): StreamedResponse
    {
        $this->ensureAccess($request, $operation);
        $disk = Storage::disk((string) config('import-export.storage_disk', 'local'));
        abort_unless($operation->status === ImportExportOperation::STATUS_COMPLETED && $operation->type === 'export'
            && $operation->output_path && $disk->exists($operation->output_path), 404);

        return $disk->download($operation->output_path, 'leads-'.$operation->created_at->format('Y-m-d-His').'.'.$operation->format);
    }

    public function report(Request $request, ImportExportOperation $operation, string $report): StreamedResponse
    {
        $this->ensureAccess($request, $operation);
        abort_unless(in_array($report, ['skipped', 'problems'], true), 404);
        $path = data_get($operation->options, "reports.{$report}");
        $disk = Storage::disk((string) config('import-export.storage_disk', 'local'));
        abort_unless($operation->status === ImportExportOperation::STATUS_COMPLETED && $operation->type === 'import'
            && is_string($path) && $disk->exists($path), 404);

        return $disk->download($path, "leads-import-{$report}-{$operation->created_at->format('Y-m-d-His')}.csv");
    }

    private function operationData(ImportExportOperation $operation): array
    {
        return [
            'id' => $operation->id, 'resource' => $operation->resource, 'type' => $operation->type,
            'status' => $operation->status, 'processing_driver' => $operation->processing_driver,
            'format' => $operation->format, 'summary' => $operation->summary,
            'reports' => array_keys(array_filter(data_get($operation->options, 'reports', []))),
            'progress' => [
                'processed' => $operation->progress_processed, 'total' => $operation->progress_total,
                'percentage' => $operation->progress_total > 0 ? (int) floor(($operation->progress_processed / $operation->progress_total) * 100) : 0,
            ],
            'error_message' => $operation->error_message,
            'created_at' => $operation->created_at?->toISOString(),
            'completed_at' => $operation->completed_at?->toISOString(),
        ];
    }

    private function ensureAccess(Request $request, ImportExportOperation $operation): void
    {
        abort_unless($operation->resource === self::RESOURCE
            && ($request->user()?->isSuperAdmin() || $operation->created_by === $request->user()?->id), 404);
    }

    private function removeOperationFiles(ImportExportOperation $operation): void
    {
        $disk = Storage::disk((string) config('import-export.storage_disk', 'local'));
        if ($operation->input_path) {
            $disk->delete($operation->input_path);
        }
        $disk->deleteDirectory("imports/crm-leads/staged/{$operation->id}");
        $disk->delete([
            "imports/crm-leads/reports/{$operation->id}-problems.csv",
            "imports/crm-leads/reports/{$operation->id}-skipped.csv",
        ]);
    }
}
