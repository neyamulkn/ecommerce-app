<?php

namespace Modules\Conversations\Http\Controllers\Admin;

use App\Contracts\Inbox\WorkspaceContext;
use App\Http\Controllers\Controller;
use App\Models\InstalledPackage;
use App\Support\ApiResponse;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;
use Modules\Conversations\Enums\Channel;
use Modules\Conversations\Http\Requests\UpdateConversationSettingsRequest;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ConversationTeam;
use Modules\Conversations\Services\CrmLinkService;

class SettingController extends Controller
{
    public function __construct(
        private readonly CrmLinkService $crm,
        private readonly WorkspaceContext $workspace,
    ) {}

    public function show(): JsonResponse
    {
        $module = $this->module();

        return ApiResponse::success([
            'settings' => $this->settings($module),
            'defaults' => $this->defaults(),
            'crm_enabled' => $this->crm->isCrmEnabled(),
            'teams' => ConversationTeam::query()->active()->orderBy('name')->get(['id', 'name']),
            'webhook_url' => url('/api/v1/whatsapp/webhook'),
            'webhook_urls' => $this->webhookUrls(),
            'webhook_accounts' => $this->webhookAccounts(),
        ]);
    }

    public function update(UpdateConversationSettingsRequest $request): JsonResponse
    {
        $module = $this->module();
        $settings = array_replace_recursive($this->defaults(), $request->validated('settings'));
        unset($settings['general']['timezone']);
        unset($settings['media']);

        if (! $this->crm->isCrmEnabled()) {
            $settings['crm']['enabled'] = false;
            $settings['crm']['auto_create_lead'] = false;
        }

        if (trim((string) $settings['security']['webhook_verify_token']) === '') {
            $settings['security']['webhook_verify_token'] = Str::random(40);
        }

        unset($settings['security']['verify_signature']);
        $settings['meta_app'] = $this->metaAppForStorage($module, (array) ($settings['meta_app'] ?? []));

        $module->update(['settings' => $settings]);

        return ApiResponse::success(['settings' => $this->maskMetaApp($settings)], 'Conversation settings saved.');
    }

    private function module(): InstalledPackage
    {
        return InstalledPackage::query()
            ->where('slug', 'conversations')
            ->where('status', '!=', InstalledPackage::STATUS_UNINSTALLED)
            ->firstOrFail();
    }

    private function settings(InstalledPackage $module): array
    {
        $settings = array_replace_recursive($this->defaults(), is_array($module->settings) ? $module->settings : []);
        unset($settings['general']['timezone']);
        unset($settings['media']);
        unset($settings['security']['verify_signature']);

        return $this->maskMetaApp($settings);
    }

    /**
     * A blank secret means "keep the saved one", since the form never receives
     * the stored value back.
     */
    private function metaAppForStorage(InstalledPackage $module, array $metaApp): array
    {
        $secret = trim((string) ($metaApp['app_secret'] ?? ''));

        $metaApp['app_secret'] = $secret !== ''
            ? Crypt::encryptString($secret)
            : (string) data_get($module->settings, 'meta_app.app_secret', '');

        return $metaApp;
    }

    private function maskMetaApp(array $settings): array
    {
        $settings['meta_app']['app_secret_set'] = filled($settings['meta_app']['app_secret'] ?? null);
        $settings['meta_app']['app_secret'] = '';

        return $settings;
    }

    private function defaults(): array
    {
        return require dirname(__DIR__, 3).'/Config/settings.php';
    }

    /**
     * Meta configures one callback URL per product, so each channel is given
     * its own endpoint rather than sharing a single one.
     */
    private function webhookUrls(): array
    {
        $urls = [];

        foreach (Channel::cases() as $channel) {
            $urls[$channel->value] = [
                'label' => $channel->label(),
                'url' => url('/api/v1/conversations/webhook/'.$channel->value),
            ];
        }

        return $urls;
    }

    private function webhookAccounts(): Collection
    {
        return ChannelAccount::query()
            ->where('workspace_key', $this->workspace->key())
            ->withMax([
                'messages as last_webhook_received_at' => fn ($query) => $query->where('direction', 'inbound'),
            ], 'created_at')
            ->orderByDesc('is_default_transactional')
            ->orderBy('label')
            ->get()
            ->each(fn (ChannelAccount $account) => $account->setAttribute(
                'has_app_secret',
                filled($account->app_secret)
            ));
    }
}
