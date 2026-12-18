<?php

namespace Addons\GoogleSheets\Http\Controllers;

use Addons\GoogleSheets\Http\Requests\ListGoogleSheetSubmissionRequest;
use Addons\GoogleSheets\Http\Resources\GoogleSheetSubmissionResource;
use Addons\GoogleSheets\Models\GoogleSheetSubmission;
use Addons\GoogleSheets\Services\GoogleSheetConnectionService;
use Addons\GoogleSheets\Services\GoogleSheetLeadSyncService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class GoogleSheetSubmissionController extends Controller
{
    public function __construct(
        private readonly GoogleSheetConnectionService $connections,
        private readonly GoogleSheetLeadSyncService $sync,
    ) {}

    public function index(ListGoogleSheetSubmissionRequest $request): JsonResponse
    {
        $page = $this->connections->submissions($request->validated());

        return response()->json([
            'success' => true,
            'data' => GoogleSheetSubmissionResource::collection($page->items()),
            'meta' => [
                'pagination_type' => 'cursor',
                'next_cursor' => $page->nextCursor()?->encode(),
                'previous_cursor' => $page->previousCursor()?->encode(),
                'has_more' => $page->hasMorePages(),
                'per_page' => $page->perPage(),
            ],
        ]);
    }

    public function retry(GoogleSheetSubmission $submission): JsonResponse
    {
        if ($submission->status !== GoogleSheetSubmission::STATUS_FAILED) {
            return ApiResponse::error('Only failed rows can be retried.', 422);
        }

        $submission = $this->sync->process($submission);

        return $submission->status === GoogleSheetSubmission::STATUS_FAILED
            ? ApiResponse::error($submission->error ?: 'The row could not be synced.', 422)
            : ApiResponse::success(new GoogleSheetSubmissionResource($submission->load('connection:id,name')), 'Row synced to CRM.');
    }
}
