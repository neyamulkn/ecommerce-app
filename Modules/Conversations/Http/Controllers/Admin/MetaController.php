<?php

namespace Modules\Conversations\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\SettingOption;
use App\Models\User;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\Conversations\Enums\Channel;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ConversationTeam;
use Modules\Conversations\Services\CrmLinkService;

class MetaController extends Controller
{
    public function __construct(private readonly CrmLinkService $crm)
    {
    }

    public function __invoke(): JsonResponse
    {
        return ApiResponse::success([
            'staff' => User::query()
                ->select('id', 'name', 'email')
                ->where('user_type', 'admin')
                ->where('status', 'active')
                ->orderBy('name')
                ->get(),
            'teams' => ConversationTeam::query()
                ->active()
                ->with(['members:id,name,email', 'manager:id,name,email'])
                ->orderBy('name')
                ->get(['id', 'name']),
            'accounts' => ChannelAccount::query()->orderBy('label')->get(),
            'channels' => Channel::options(),
            'labels' => SettingOption::query()
                ->forModule('conversations')
                ->forGroup('labels')
                ->where('is_active', true)
                ->orderBy('sort_order')
                ->orderBy('name')
                ->get(['id', 'key', 'name', 'color']),
            'crm_enabled' => $this->crm->isCrmEnabled(),
            'statuses' => [
                ['value' => 'open', 'label' => 'Open'],
                ['value' => 'pending', 'label' => 'Pending customer'],
                ['value' => 'resolved', 'label' => 'Resolved'],
                ['value' => 'closed', 'label' => 'Closed'],
            ],
        ]);
    }
}
