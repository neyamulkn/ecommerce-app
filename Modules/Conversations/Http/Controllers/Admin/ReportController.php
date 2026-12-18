<?php

namespace Modules\Conversations\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Illuminate\Validation\Rule;
use Modules\Conversations\Enums\Channel;
use Modules\Conversations\Services\ReportService;

class ReportController extends Controller
{
    public function __construct(private readonly ReportService $reports)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
            'channel' => ['nullable', Rule::in(Channel::values())],
            'account_id' => ['nullable', 'integer', 'exists:communication_accounts,id'],
            'assigned_to' => ['nullable', 'integer', 'exists:users,id'],
        ]);

        return ApiResponse::success($this->reports->overview($filters));
    }

    public function export(Request $request): StreamedResponse
    {
        $filters = $request->validate([
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
            'channel' => ['nullable', Rule::in(Channel::values())],
            'account_id' => ['nullable', 'integer', 'exists:communication_accounts,id'],
            'assigned_to' => ['nullable', 'integer', 'exists:users,id'],
        ]);
        $rows = $this->reports->csvRows($filters);

        return response()->streamDownload(function () use ($rows): void {
            $stream = fopen('php://output', 'wb');
            fwrite($stream, "\xEF\xBB\xBF");
            foreach ($rows as $row) {
                fputcsv($stream, array_map(\App\Support\CsvCell::safe(...), $row));
            }
            fclose($stream);
        }, 'conversations-report-' . now()->format('Y-m-d-His') . '.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
