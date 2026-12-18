<?php

namespace Modules\CRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\CRM\Http\Resources\CrmRecordResource;
use Modules\CRM\Services\CrmTodayWorkService;

class CrmTodayWorkController extends Controller
{
    public function __invoke(Request $request, CrmTodayWorkService $todayWork): JsonResponse
    {
        $sections = collect($todayWork->sections($request->user()))
            ->map(fn ($records): array => [
                'total' => $records->total(),
                'items' => CrmRecordResource::collection($records->items()),
            ]);

        return ApiResponse::success(['sections' => $sections]);
    }
}
