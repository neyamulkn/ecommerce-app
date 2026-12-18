<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ProfitLossReportExportRequest;
use App\Http\Requests\Admin\ProfitLossReportRequest;
use App\Services\ProfitLossReportExportService;
use App\Services\ProfitLossReportService;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class ProfitLossReportController extends Controller
{
    public function __construct(private readonly ProfitLossReportService $report) {}

    public function __invoke(ProfitLossReportRequest $request): JsonResponse
    {
        $filters = $request->validated();

        return response()->json([
            'success' => true,
            'message' => 'Profit and loss report loaded successfully.',
            'data' => $this->report->generate($filters, $request->boolean('refresh')),
        ]);
    }

    public function export(
        ProfitLossReportExportRequest $request,
        ProfitLossReportExportService $exports,
    ): BinaryFileResponse {
        return $exports->download($request->validated());
    }
}
