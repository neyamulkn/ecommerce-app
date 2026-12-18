<?php

namespace Modules\Marketing\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Modules\Marketing\Services\MarketingReportService;

class MarketingReportController extends Controller
{
    public function __construct(private readonly MarketingReportService $reports) {}

    public function __invoke(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'campaign_id' => ['nullable', 'integer', 'exists:marketing_campaigns,id'],
            'search' => ['nullable', 'string', 'max:150'],
            'status' => ['nullable', Rule::in(['draft', 'scheduled', 'queued', 'processing', 'paused', 'completed', 'failed'])],
            'channel' => ['nullable', Rule::in(['email', 'sms', 'whatsapp'])],
        ]);

        return ApiResponse::success($this->reports->reports($validated));
    }
}
