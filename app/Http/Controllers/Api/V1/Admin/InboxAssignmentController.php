<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AssignInboxItemRequest;
use App\Http\Resources\Admin\InboxItemResource;
use App\Models\InboxItemSource;
use App\Services\Inbox\InboxAssignmentService;
use App\Services\Inbox\InboxQueryService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class InboxAssignmentController extends Controller
{
    public function __construct(
        private readonly InboxQueryService $queries,
        private readonly InboxAssignmentService $assignments,
    ) {}

    public function update(AssignInboxItemRequest $request, int $item): JsonResponse
    {
        $inboxItem = $this->queries->find($item, $request->user());
        $source = InboxItemSource::query()
            ->where('inbox_item_id', $inboxItem->id)
            ->findOrFail((int) $request->validated('source_id'));
        $updated = $this->assignments->assign(
            $inboxItem,
            $source,
            $request->validated('user_ids'),
            $request->user(),
        );

        return ApiResponse::success(new InboxItemResource($updated), 'Inbox assignees updated.');
    }
}
