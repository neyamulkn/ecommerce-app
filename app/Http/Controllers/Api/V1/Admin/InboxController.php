<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Contracts\Inbox\InboxAssignableProvider;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\InboxIndexRequest;
use App\Http\Requests\Admin\UpdateInboxStatusRequest;
use App\Http\Resources\Admin\InboxItemResource;
use App\Http\Resources\Admin\InboxMessageResource;
use App\Services\Inbox\EnquiryInboxService;
use App\Services\Inbox\InboxMessageMutationService;
use App\Services\Inbox\InboxProviderRegistry;
use App\Services\Inbox\InboxQueryService;
use App\Services\Inbox\InboxReadService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InboxController extends Controller
{
    public function __construct(
        private readonly InboxQueryService $queries,
        private readonly InboxProviderRegistry $providers,
        private readonly InboxMessageMutationService $messageMutations,
        private readonly EnquiryInboxService $enquiries,
        private readonly InboxReadService $reads,
    ) {}

    public function index(InboxIndexRequest $request): JsonResponse
    {
        $items = $this->queries->items($request->validated(), $request->user());

        return ApiResponse::paginated(
            $items,
            InboxItemResource::collection($items->getCollection()),
        );
    }

    public function sources(Request $request): JsonResponse
    {
        return ApiResponse::success($this->providers->descriptors($request->user()));
    }

    public function show(Request $request, int $item): JsonResponse
    {
        $inboxItem = $this->queries->find($item, $request->user());
        $available = $this->providers->availableFor($request->user());

        foreach ($inboxItem->sources as $source) {
            $provider = $available->get($source->provider_key);
            $source->setAttribute(
                'can_reply',
                (bool) $source->can_reply && $provider?->canReply($inboxItem, $source, $request->user()),
            );
            $source->setAttribute('supports_internal', $provider?->supportsVisibility('internal') ?? false);
            $source->setAttribute('supports_attachments', $provider?->supportsAttachments() ?? false);
            $source->setAttribute('attachment_rules', $provider?->attachmentRules() ?? []);
            $source->setAttribute(
                'can_assign',
                $provider instanceof InboxAssignableProvider
                    ? $provider->canAssign($inboxItem, $source, $request->user())
                    : $provider && ($request->user()->isSuperAdmin() || $request->user()->hasPermission($provider->permission())),
            );
        }

        if ($inboxItem->sources->contains('provider_key', 'enquiries')) {
            $inboxItem->setAttribute('enquiry_details', $this->enquiries->details($inboxItem));
        }

        return ApiResponse::success(new InboxItemResource($inboxItem));
    }

    public function messages(Request $request, int $item): JsonResponse
    {
        $inboxItem = $this->queries->find($item, $request->user());
        $perPage = max(10, min($request->integer('per_page', (int) config('inbox.pagination.messages', 30)), 50));
        $messages = $this->queries->messages($inboxItem, $perPage);
        $messages->getCollection()->each(
            fn ($message) => $this->messageMutations->decorate($inboxItem, $message, $request->user()),
        );
        $messages->setCollection($messages->getCollection()->reverse()->values());

        return ApiResponse::paginated(
            $messages,
            InboxMessageResource::collection($messages->getCollection()),
        );
    }

    public function markRead(Request $request, int $item): JsonResponse
    {
        $inboxItem = $this->queries->find($item, $request->user());
        $this->reads->markRead($inboxItem->id, $request->user()->id);

        return ApiResponse::success(null, 'Inbox item marked as read.');
    }

    public function updateStatus(UpdateInboxStatusRequest $request, int $item): JsonResponse
    {
        $inboxItem = $this->queries->find($item, $request->user());
        $updated = $this->enquiries->updateStatus($inboxItem, $request->validated('status'));

        return ApiResponse::success(new InboxItemResource($updated), 'Enquiry status updated.');
    }
}
