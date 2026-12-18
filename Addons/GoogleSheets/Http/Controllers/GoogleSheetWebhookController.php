<?php

namespace Addons\GoogleSheets\Http\Controllers;

use Addons\GoogleSheets\Http\Requests\GoogleSheetWebhookRequest;
use Addons\GoogleSheets\Models\GoogleSheetConnection;
use Addons\GoogleSheets\Services\GoogleSheetLeadSyncService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class GoogleSheetWebhookController extends Controller
{
    public function __construct(private readonly GoogleSheetLeadSyncService $sync) {}

    public function __invoke(GoogleSheetWebhookRequest $request, string $uuid): JsonResponse
    {
        $connection = GoogleSheetConnection::query()->where('uuid', $uuid)->first();
        $secret = (string) $request->header('X-Webhook-Secret');

        if (! $connection || $secret === '' || ! hash_equals((string) $connection->secret, $secret)) {
            return ApiResponse::error('Invalid webhook credentials.', 401);
        }

        if (! $connection->is_active) {
            return ApiResponse::error('This Google Sheet connection is paused.', 403);
        }

        return ApiResponse::success($this->sync->receive($connection, $request->validated()), 'Received.');
    }
}
