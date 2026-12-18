<?php

namespace Addons\DocumentIntelligence\Http\Controllers;

use Addons\DocumentIntelligence\Models\OcrScan;
use Addons\DocumentIntelligence\Models\OcrSetting;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class OcrDashboardController extends Controller
{
    public function index(): JsonResponse
    {
        $statusCounts = OcrScan::query()
            ->selectRaw('status, count(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        $moduleCounts = OcrScan::query()
            ->selectRaw('module_name, count(*) as total')
            ->groupBy('module_name')
            ->orderByDesc('total')
            ->pluck('total', 'module_name');

        $recentScans = OcrScan::query()->latest()->limit(8)->get([
            'id', 'module_name', 'document_type', 'reference_type', 'reference_id',
            'status', 'confidence', 'created_at',
        ]);

        return ApiResponse::success([
            'settings' => OcrSetting::current(),
            'totals' => [
                'total_scans' => (int) OcrScan::query()->count(),
                'completed' => (int) ($statusCounts['completed'] ?? 0),
                'reviewed' => (int) ($statusCounts['reviewed'] ?? 0),
                'failed' => (int) ($statusCounts['failed'] ?? 0),
                'pending_review' => (int) ($statusCounts['completed'] ?? 0),
            ],
            'by_module' => $moduleCounts,
            'recent_scans' => $recentScans,
        ]);
    }
}
