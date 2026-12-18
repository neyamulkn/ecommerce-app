<?php

namespace Modules\HRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\HRM\Http\Requests\ReportEmployeeLookupRequest;
use Modules\HRM\Http\Requests\RunReportRequest;
use Modules\HRM\Services\AttendanceReportPdfService;
use Modules\HRM\Services\ReportService;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportController extends Controller
{
    public function __construct(
        private readonly ReportService $reports,
        private readonly AttendanceReportPdfService $attendancePdf,
    ) {}

    public function types(): JsonResponse
    {
        return ApiResponse::success(
            collect(ReportService::TYPES)
                ->except(ReportService::HIDDEN_TYPES)
                ->map(fn ($label, $value) => ['value' => $value, 'label' => $label])
                ->values()
        );
    }

    public function run(RunReportRequest $request): JsonResponse
    {
        $data = $request->validated();

        return ApiResponse::success($this->reports->runPage($data['type'], $data));
    }

    public function employees(ReportEmployeeLookupRequest $request): JsonResponse
    {
        return ApiResponse::success($this->reports->employeeOptions($request->validated()));
    }

    public function printData(RunReportRequest $request): JsonResponse
    {
        $data = $request->validated();

        return ApiResponse::success($this->reports->run($data['type'], $data));
    }

    public function export(RunReportRequest $request): StreamedResponse
    {
        $data = $request->validated();

        $report = $this->reports->run($data['type'], $data);
        $filename = $data['type'].'-'.now()->format('Y-m-d-His').'.csv';

        return response()->streamDownload(function () use ($report): void {
            $stream = fopen('php://output', 'w');
            fwrite($stream, "\xEF\xBB\xBF");
            fputcsv($stream, array_map($this->safeCsvValue(...), $report['columns']));
            foreach ($report['rows'] as $row) {
                fputcsv($stream, array_map($this->safeCsvValue(...), $row));
            }
            fclose($stream);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function exportPdf(RunReportRequest $request)
    {
        $data = $request->validated();

        return $this->attendancePdf->build($data)->download($this->attendancePdf->filename($data));
    }

    private function safeCsvValue(mixed $value): string
    {
        return \App\Support\CsvCell::safe($value);
    }
}
