<?php

namespace Modules\Conversations\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\InstalledPackage;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Conversations\Http\Requests\ConversationAssignRequest;
use Modules\Conversations\Http\Requests\ConversationBulkActionRequest;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Services\ConversationService;
use Modules\Conversations\Services\CrmLinkService;
use Modules\Conversations\Services\MessageService;
use Modules\Conversations\Services\OperationalNotificationService;

class ConversationController extends Controller
{
    public function __construct(
        private readonly ConversationService $conversations,
        private readonly CrmLinkService $crm,
        private readonly OperationalNotificationService $notifications,
        private readonly MessageService $messages,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $conversations = $this->conversations->list(
            $request->only(['status', 'assigned', 'team_scope', 'channel', 'account_id', 'team_id', 'priority', 'unread', 'label', 'linked', 'message_status', 'date_from', 'date_to', 'search', 'per_page']),
            $user?->id,
            $user && $user->hasPermission('conversations-inbox-view-all')
        );

        return ApiResponse::success([
            'items' => $conversations->items(),
            'meta' => ApiResponse::paginationMeta($conversations),
            'counts' => $this->conversations->counts(
                $request->only(['channel', 'account_id', 'team_id', 'priority', 'label', 'date_from', 'date_to', 'search']),
                $user?->id,
                $user && $user->hasPermission('conversations-inbox-view-all')
            ),
            'response_sla_minutes' => $this->conversations->responseSlaMinutes(),
        ]);
    }

    public function bulkAction(ConversationBulkActionRequest $request): JsonResponse
    {
        $data = $request->validated();
        $accessibleCount = Conversation::query()
            ->whereKey($data['conversation_ids'])
            ->get()
            ->filter(fn (Conversation $conversation): bool => $this->conversations->canAccess($conversation, $request->user()))
            ->count();
        abort_unless($accessibleCount === count($data['conversation_ids']), 404);

        $count = $this->conversations->bulkAction(
            $data['conversation_ids'],
            $data['action'],
            $data['value'] ?? null,
            $request->user()->id
        );

        return ApiResponse::success(['updated' => $count], "{$count} conversations updated.");
    }

    public function show(Request $request, Conversation $conversation): JsonResponse
    {
        $this->authorizeAccess($request, $conversation);
        $conversation->load([
            'contact',
            'account',
            'assignee',
            'assignedTeam',
            'notes' => fn ($query) => $query->limit(50),
            'notes.user:id,name',
            'assignmentHistory' => fn ($query) => $query->limit(20),
            'assignmentHistory.assignedStaff:id,name',
            'assignmentHistory.assignedTeam:id,name',
            'assignmentHistory.assignedByUser:id,name',
        ]);

        $messages = $conversation->messages()
            ->with(['media', 'replyTo:id,body,type'])
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate(min(50, max(10, $request->integer('per_page', 30))));

        return ApiResponse::success([
            'conversation' => $conversation,
            'can_send_freeform' => $this->messages->canReplyFreeform($conversation),
            'channel' => $conversation->channel,
            'supports_templates' => $conversation->channelEnum()->supportsTemplates(),
            'messages' => $messages->items(),
            'messages_meta' => ApiResponse::paginationMeta($messages),
            'crm_lead' => $this->crm->leadFor($conversation->contact),
            'auto_mark_read' => (bool) data_get(
                InstalledPackage::query()->where('slug', 'conversations')->value('settings') ?? [],
                'inbox.auto_mark_read',
                true
            ),
        ]);
    }

    public function assign(ConversationAssignRequest $request, Conversation $conversation): JsonResponse
    {
        $this->authorizeAccess($request, $conversation);
        $data = $request->validated();

        $conversation = $this->conversations->assign(
            $conversation,
            $data['assigned_to'] ?? null,
            $data['assigned_team_id'] ?? null,
            $request->user()->id
        );

        return ApiResponse::success($conversation->load(['assignee', 'assignedTeam']), 'Conversation assigned.');
    }

    public function claim(Request $request, Conversation $conversation): JsonResponse
    {
        $this->authorizeAccess($request, $conversation);
        $conversation = $this->conversations->claim($conversation, $request->user()->id);

        return ApiResponse::success($conversation->load(['assignee', 'assignedTeam']), 'Conversation assigned to you.');
    }

    public function updateStatus(Request $request, Conversation $conversation): JsonResponse
    {
        $this->authorizeAccess($request, $conversation);
        $data = $request->validate([
            'status' => 'required|in:open,pending,resolved,closed',
        ]);

        return ApiResponse::success(
            $this->conversations->updateStatus($conversation, $data['status']),
            'Conversation status updated.'
        );
    }

    public function markRead(Request $request, Conversation $conversation): JsonResponse
    {
        $this->authorizeAccess($request, $conversation);
        $this->conversations->markRead($conversation);

        return ApiResponse::success(null, 'Conversation marked as read.');
    }

    public function updateLabels(Request $request, Conversation $conversation): JsonResponse
    {
        $this->authorizeAccess($request, $conversation);
        $data = $request->validate([
            'labels' => 'required|array',
            'labels.*' => 'string|max:100',
        ]);

        $conversation->update(['labels' => $data['labels']]);

        return ApiResponse::success($conversation->refresh(), 'Labels updated.');
    }

    public function updatePriority(Request $request, Conversation $conversation): JsonResponse
    {
        $this->authorizeAccess($request, $conversation);
        $data = $request->validate(['priority' => 'required|in:low,normal,high,urgent']);
        $conversation->update($data);
        if ($data['priority'] === 'urgent') {
            $this->notifications->highPriority($conversation->refresh()->loadMissing(['contact', 'assignedTeam']));
        }

        return ApiResponse::success($conversation->refresh(), 'Priority updated.');
    }

    public function storeNote(Request $request, Conversation $conversation): JsonResponse
    {
        $this->authorizeAccess($request, $conversation);
        $data = $request->validate(['body' => 'required|string|max:5000']);
        $note = $conversation->notes()->create(['user_id' => $request->user()?->id, 'body' => $data['body']]);

        return ApiResponse::success($note->load('user:id,name'), 'Internal note added.', 201);
    }

    private function authorizeAccess(Request $request, Conversation $conversation): void
    {
        abort_unless($request->user() && $this->conversations->canAccess($conversation, $request->user()), 403);
    }
}
