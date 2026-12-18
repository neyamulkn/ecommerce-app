<?php

namespace Modules\CRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\CRM\Http\Requests\Admin\CrmCalendarIndexRequest;
use Modules\CRM\Services\CrmCalendarService;

class CrmCalendarController extends Controller
{
    public function __invoke(
        CrmCalendarIndexRequest $request,
        CrmCalendarService $calendar
    ): JsonResponse {
        return ApiResponse::success(
            $calendar->month($request->user(), $request->validated('month'))
        );
    }
}
