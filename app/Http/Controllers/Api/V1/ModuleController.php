<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ModuleRecordOptionsRequest;
use App\Services\Modules\ModuleOptionService;
use App\Services\Modules\ModuleRecordService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use InvalidArgumentException;

class ModuleController extends Controller
{
    public function __construct(
        private readonly ModuleOptionService $service,
        private readonly ModuleRecordService $records,
    ) {}

    public function options(): JsonResponse
    {
        return ApiResponse::success(
            $this->service->activeOptions(),
            'Active module options loaded successfully.'
        );
    }

    public function recordSources(): JsonResponse
    {
        return ApiResponse::success(
            $this->service->recordSources(),
            'Module record sources loaded successfully.'
        );
    }

    public function moduleRecords(
        ModuleRecordOptionsRequest $request,
        string $moduleKey,
        string $resourceType,
    ): JsonResponse {
        try {
            $records = $this->records->options(
                $moduleKey,
                $resourceType,
                $request->validated('search'),
                $request->validated('selected_id'),
                (int) ($request->validated('limit') ?? 20),
                $request->user(),
            );
        } catch (InvalidArgumentException $exception) {
            return ApiResponse::error($exception->getMessage(), 404);
        }

        return ApiResponse::success($records, 'Module records loaded successfully.');
    }

    public function moduleRecord(Request $request, string $moduleKey, string $resourceType, int $recordId): JsonResponse
    {
        try {
            $record = $this->records->option($moduleKey, $resourceType, $recordId, $request->user());
        } catch (InvalidArgumentException $exception) {
            return ApiResponse::error($exception->getMessage(), 404);
        }

        if (! $record) {
            return ApiResponse::error('Module record not found.', 404);
        }

        return ApiResponse::success($record, 'Module record loaded successfully.');
    }
}
