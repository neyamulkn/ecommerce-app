<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\StoreInboxMessageRequest;
use App\Http\Requests\Admin\UpdateInboxMessageRequest;
use App\Http\Resources\Admin\InboxMessageResource;
use App\Models\InboxItemSource;
use App\Services\Inbox\InboxMessageMutationService;
use App\Services\Inbox\InboxMessageService;
use App\Services\Inbox\InboxQueryService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InboxMessageController extends Controller
{
    public function __construct(
        private readonly InboxQueryService $queries,
        private readonly InboxMessageService $messages,
        private readonly InboxMessageMutationService $mutations,
    ) {}

    public function store(StoreInboxMessageRequest $request, int $item): JsonResponse
    {
        $inboxItem = $this->queries->find($item, $request->user());
        $source = InboxItemSource::query()
            ->where('inbox_item_id', $inboxItem->id)
            ->findOrFail((int) $request->validated('source_id'));
        $message = $this->messages->reply($inboxItem, $source, $request->validated(), $request->user(), $request->file('attachments', []));
        $this->mutations->decorate($inboxItem, $message, $request->user());

        return ApiResponse::success(new InboxMessageResource($message), 'Reply queued for delivery.', 201);
    }

    public function update(UpdateInboxMessageRequest $request, int $item, int $message): JsonResponse
    {
        $inboxItem = $this->queries->find($item, $request->user());
        $inboxMessage = $inboxItem->messages()->with('source')->findOrFail($message);
        $updated = $this->mutations->update(
            $inboxItem,
            $inboxMessage,
            (string) $request->validated('body', ''),
            $request->user(),
            $request->file('attachments', []),
            $request->validated('remove_attachment_ids', []),
        );

        return ApiResponse::success(new InboxMessageResource($updated), 'Message updated successfully.');
    }

    public function destroy(Request $request, int $item, int $message): JsonResponse
    {
        $inboxItem = $this->queries->find($item, $request->user());
        $inboxMessage = $inboxItem->messages()->with('source')->findOrFail($message);
        $this->mutations->delete($inboxItem, $inboxMessage, $request->user());

        return ApiResponse::success(null, 'Message deleted successfully.');
    }
}
