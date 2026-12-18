<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\IndexActivityLogRequest;
use App\Http\Resources\Admin\ActivityTimelineResource;
use App\Models\ActivityTimeline;
use App\Services\ActivityTimelineService;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ActivityLogController extends Controller
{
    public function __construct(private readonly ActivityTimelineService $activityTimelineService) {}

    public function index(IndexActivityLogRequest $request): JsonResponse
    {
        $this->activityTimelineService->pruneExpiredIfDue();

        $logs = $this->activityTimelineService->paginate($request->validated());

        return response()->json([
            'success' => true,
            'message' => 'Activity logs loaded successfully.',
            'data' => ActivityTimelineResource::collection($logs->items()),
            'meta' => [
                'current_page' => $logs->currentPage(),
                'last_page' => $logs->lastPage(),
                'per_page' => $logs->perPage(),
                'total' => $logs->total(),
                'from' => $logs->firstItem(),
                'to' => $logs->lastItem(),
            ],
        ]);
    }

    public function summary(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Activity log summary loaded successfully.',
            'data' => [
                'stats' => $this->activityTimelineService->stats(),
                'options' => $this->activityTimelineService->options(),
            ],
        ]);
    }

    public function export(IndexActivityLogRequest $request): StreamedResponse
    {
        $filters = $request->safe()->except(['page', 'per_page']);
        $query = $this->activityTimelineService->exportQuery($filters);
        $filename = 'activity-logs-'.now()->format('Y-m-d-His').'.csv';
        $userId = $request->user()?->id;

        return response()->streamDownload(function () use ($query, $filters, $userId): void {
            $stream = fopen('php://output', 'w');
            fwrite($stream, "\xEF\xBB\xBF");
            fputcsv($stream, ['Date', 'Module', 'Action', 'Event', 'User', 'Title', 'Description', 'IP address', 'User agent']);

            foreach ($query->lazyByIdDesc(500) as $row) {
                fputcsv($stream, array_map($this->csvCell(...), [
                    $row->created_at ? \App\Support\TimezoneDateTime::forDisplay($row->created_at, business_timezone())->format('Y-m-d H:i:s') : null,
                    $row->module_key,
                    $row->type,
                    $row->event_key,
                    $row->actor_name ?? $row->user?->name ?? 'System',
                    $row->title,
                    $row->description,
                    $row->ip_address,
                    $row->user_agent,
                ]));
            }

            fclose($stream);

            $this->activityTimelineService->record(
                eventKey: 'audit.activity_logs_exported',
                moduleKey: 'audit',
                title: 'Activity Logs Exported',
                description: 'An administrator exported filtered activity logs.',
                userId: $userId,
                group: 'security',
                type: 'activity_logs_exported',
                data: ['filters' => $filters],
                severity: ActivityTimeline::SEVERITY_WARNING,
            );
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function csvCell(mixed $value): string
    {
        return \App\Support\CsvCell::safe($value);
    }
}
