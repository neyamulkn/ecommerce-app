<?php

namespace Addons\DocumentIntelligence\Http\Controllers;

use Addons\DocumentIntelligence\Http\Requests\ReviewOcrScanRequest;
use Addons\DocumentIntelligence\Http\Requests\ScanDocumentRequest;
use Addons\DocumentIntelligence\Models\OcrScan;
use Addons\DocumentIntelligence\Models\OcrSetting;
use Addons\DocumentIntelligence\Services\DocumentOcrService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OcrScanController extends Controller
{
    public function __construct(private readonly DocumentOcrService $ocrService)
    {
    }

    public function documentTypes(): JsonResponse
    {
        $counts = OcrScan::query()
            ->selectRaw('document_type, count(*) as total')
            ->groupBy('document_type')
            ->pluck('total', 'document_type');

        $settings = OcrSetting::current();

        $documentTypes = collect(config('document-intelligence.document_types', []))
            ->map(fn ($label, $key) => [
                'key' => $key,
                'label' => $label,
                'scan_count' => (int) ($counts[$key] ?? 0),
                'enabled' => $settings->isDocumentTypeEnabled($key),
            ])
            ->values();

        return ApiResponse::success([
            'ocr_enabled' => (bool) $settings->enabled,
            'document_types' => $documentTypes,
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'module_name' => ['nullable', 'string', 'max:50'],
            'document_type' => ['nullable', 'string', 'max:50'],
            'status' => ['nullable', 'string', 'max:20'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $scans = OcrScan::query()
            ->when($filters['module_name'] ?? null, fn ($query, $value) => $query->where('module_name', $value))
            ->when($filters['document_type'] ?? null, fn ($query, $value) => $query->where('document_type', $value))
            ->when($filters['status'] ?? null, fn ($query, $value) => $query->where('status', $value))
            ->latest()
            ->paginate($filters['per_page'] ?? 20);

        return ApiResponse::success([
            'items' => $scans->items(),
            'meta' => ApiResponse::paginationMeta($scans),
        ]);
    }

    public function store(ScanDocumentRequest $request): JsonResponse
    {
        try {
            $scan = $this->ocrService->scan(
                $request->file('file'),
                $request->string('module_name')->toString(),
                $request->string('document_type')->toString(),
                $request->input('reference_type'),
                $request->integer('reference_id') ?: null,
                $request->user()?->id,
            );
        } catch (\Throwable $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success($scan, 'Document scanned successfully.');
    }

    public function show(OcrScan $scan): JsonResponse
    {
        return ApiResponse::success($scan);
    }

    public function review(ReviewOcrScanRequest $request, OcrScan $scan): JsonResponse
    {
        $scan = $this->ocrService->review($scan, $request->validated('reviewed_data'), $request->user()?->id ?? 0);

        return ApiResponse::success($scan, 'Scan reviewed and applied.');
    }
}
