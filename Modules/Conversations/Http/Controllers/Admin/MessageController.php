<?php

namespace Modules\Conversations\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Conversations\Http\Requests\SendMessageRequest;
use Modules\Conversations\Http\Requests\SendTemplateRequest;
use Modules\Conversations\Models\Conversation;
use Modules\Conversations\Models\ConversationMessage;
use Modules\Conversations\Models\ChannelTemplate;
use Modules\Conversations\Services\ConversationService;
use Modules\Conversations\Services\MessageService;
use RuntimeException;

class MessageController extends Controller
{
    public function __construct(
        private readonly MessageService $messages,
        private readonly ConversationService $conversations,
    ) {}

    public function store(SendMessageRequest $request, Conversation $conversation): JsonResponse
    {
        $this->authorizeAccess($request, $conversation);

        try {
            if ($request->hasFile('media_file')) {
                $file = $request->file('media_file');
                $message = $this->messages->sendMedia(
                    $conversation,
                    $file,
                    $this->resolveMediaType($file->getClientMimeType()),
                    $request->input('caption'),
                    $request->user()?->id
                );
            } else {
                $message = $this->messages->sendText($conversation, (string) $request->input('body'), $request->user()?->id, $request->integer('reply_to_message_id') ?: null);
            }
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success($message->load('media'), 'Message queued for delivery.', 201);
    }

    public function retry(Request $request, ConversationMessage $message): JsonResponse
    {
        $this->authorizeAccess($request, $message->conversation);

        try {
            return ApiResponse::success($this->messages->retry($message), 'Message queued for retry.');
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }
    }

    public function sendTemplate(SendTemplateRequest $request, Conversation $conversation): JsonResponse
    {
        $this->authorizeAccess($request, $conversation);
        $data = $request->validated();

        $template = ChannelTemplate::query()
            ->where('account_id', $conversation->account_id)
            ->where('is_quick_reply', false)
            ->where('status', 'approved')
            ->findOrFail($data['template_id']);

        try {
            $message = $this->messages->sendTemplate(
                $conversation,
                $template,
                $request->user()?->id,
                $data['parameters'] ?? []
            );
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success($message, 'Template message queued for delivery.', 201);
    }

    private function resolveMediaType(?string $mimeType): string
    {
        return match (true) {
            str_starts_with((string) $mimeType, 'image/') => 'image',
            str_starts_with((string) $mimeType, 'audio/') => 'audio',
            str_starts_with((string) $mimeType, 'video/') => 'video',
            default => 'document',
        };
    }

    private function authorizeAccess(Request $request, Conversation $conversation): void
    {
        abort_unless($request->user() && $this->conversations->canAccess($conversation, $request->user()), 403);
    }
}
