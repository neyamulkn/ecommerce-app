<?php

namespace Modules\Conversations\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\Conversations\Channels\ChannelManager;
use Modules\Conversations\Channels\Data\ChannelProfileConfig;
use Modules\Conversations\Http\Requests\ChannelProfileRequest;
use Modules\Conversations\Models\ChannelAccount;

/**
 * Conversation entry points for a Messenger or Instagram account: the greeting
 * a first-time visitor sees, the ice breakers they can tap, and the persistent
 * menu. WhatsApp has no equivalent.
 */
class ChannelProfileController extends Controller
{
    public function __construct(private readonly ChannelManager $channels)
    {
    }

    public function show(ChannelAccount $account): JsonResponse
    {
        $driver = $this->channels->forAccount($account);

        return ApiResponse::success([
            'supported' => $driver->supportsProfileSetup(),
            'channel' => $account->channel,
            'profile' => ChannelProfileConfig::fromArray($account->profile_config)->toArray(),
            'pushed_at' => $account->profile_pushed_at?->toIso8601String(),
        ]);
    }

    public function update(ChannelProfileRequest $request, ChannelAccount $account): JsonResponse
    {
        $driver = $this->channels->forAccount($account);

        if (! $driver->supportsProfileSetup()) {
            return ApiResponse::error($account->channelLabel() . ' has no configurable conversation entry points.', 422);
        }

        $config = ChannelProfileConfig::fromArray($request->validated('profile'));
        $result = $driver->pushProfileSetup($account, $config);

        if (! ($result['ok'] ?? false)) {
            return ApiResponse::error((string) ($result['message'] ?? 'Could not publish the entry points.'), 422);
        }

        // Only store what Meta actually accepted, so the UI never shows a
        // configuration that is not live.
        $account->update([
            'profile_config' => $config->toArray(),
            'profile_pushed_at' => now(),
        ]);

        return ApiResponse::success([
            'profile' => $config->toArray(),
            'pushed_at' => $account->refresh()->profile_pushed_at?->toIso8601String(),
        ], (string) $result['message']);
    }
}
