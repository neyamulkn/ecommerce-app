<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\NotificationRecipientResource;
use App\Models\NotificationUser;
use App\Services\RealtimeSettingsService;
use App\Support\ApiResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();

        $query = NotificationUser::with([
                'notification.creator:id,name,photo',
            ])
            ->where('user_id', $user->id);

        if ($request->filled('panel')) {
            $panel = (string) $request->string('panel');

            $query->where(function ($query) use ($panel): void {
                $query->where('panel', $panel)
                    ->orWhereNull('panel');
            });
        }

        $notifications = $query
            ->latest('id')
            ->paginate(20);

        return ApiResponse::success([
            'items' => NotificationRecipientResource::collection($notifications->items())->resolve($request),
            'meta' => ApiResponse::paginationMeta($notifications),
        ], 'Notifications fetched successfully.');
    }

    public function unreadCount(Request $request)
    {
        $count = NotificationUser::where('user_id', $request->user()->id)
            ->whereNull('read_at')
            ->count();

        return ApiResponse::success([
            'count' => $count,
        ]);
    }

    public function realtimeConfig(RealtimeSettingsService $realtime)
    {
        return ApiResponse::success($realtime->clientConfig());
    }

    public function markSeen(Request $request, int $id)
    {
        $recipient = NotificationUser::where('id', $id)
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        if (!$recipient->seen_at) {
            $recipient->update([
                'seen_at' => now(),
            ]);
        }

        return response()->json([
            'status' => true,
            'message' => 'Notification marked as seen.',
        ]);
    }

    public function markRead(Request $request, int $id)
    {
        $recipient = NotificationUser::where('id', $id)
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        if (!$recipient->read_at) {
            $recipient->update([
                'read_at' => now(),
                'seen_at' => $recipient->seen_at ?: now(),
            ]);
        }

        return response()->json([
            'status' => true,
            'message' => 'Notification marked as read.',
        ]);
    }

    public function markAllSeen(Request $request)
    {
        NotificationUser::where('user_id', $request->user()->id)
            ->whereNull('seen_at')
            ->update([
                'seen_at' => now(),
                'updated_at' => now(),
            ]);

        return response()->json([
            'status' => true,
            'message' => 'All notifications marked as seen.',
        ]);
    }

    public function markAllRead(Request $request)
    {
        NotificationUser::where('user_id', $request->user()->id)
            ->whereNull('read_at')
            ->update([
                'read_at' => now(),
                'seen_at' => now(),
                'updated_at' => now(),
            ]);

        return response()->json([
            'status' => true,
            'message' => 'All notifications marked as read.',
        ]);
    }
}
