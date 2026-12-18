<?php

namespace Modules\Conversations\Services;

use App\Contracts\Inbox\WorkspaceContext;
use App\Models\CommunicationProviderTemplate;
use App\Services\CommunicationProviderTemplateService;
use Illuminate\Support\Collection;
use Modules\Conversations\Enums\Channel;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ChannelTemplate;

class TemplateService
{
    public function __construct(
        private readonly WorkspaceContext $workspace,
        private readonly CommunicationProviderTemplateService $providerTemplates,
    ) {}

    public function list(array $filters = []): Collection
    {
        return ChannelTemplate::query()
            ->where('workspace_key', $this->workspace->key())
            ->when(
                array_key_exists('is_quick_reply', $filters)
                    && $filters['is_quick_reply'] !== null,
                fn ($query) => $query->where(
                    'is_quick_reply',
                    (bool) $filters['is_quick_reply'],
                )
            )
            ->when(
                $filters['account_id'] ?? null,
                fn ($query, $id) => $query->where('communication_account_id', $id)
            )
            ->forChannel($filters['channel'] ?? null)
            ->orderBy('name')
            ->get();
    }

    public function createQuickReply(array $data): ChannelTemplate
    {
        return ChannelTemplate::create([
            'name' => $data['name'],
            'workspace_key' => $this->workspace->key(),
            'provider' => 'local',
            'body' => $data['body'],
            'shortcut' => $this->normalizeShortcut($data['shortcut'] ?? $data['name']),
            'is_quick_reply' => true,
            'status' => 'local',
            'language' => 'en_US',
            'channel' => $data['channel'] ?? Channel::WhatsApp->value,
        ]);
    }

    public function updateQuickReply(
        ChannelTemplate $template,
        array $data,
    ): ChannelTemplate {
        $this->assertTemplateWorkspace($template);

        $template->update([
            'name' => $data['name'] ?? $template->name,
            'body' => $data['body'] ?? $template->body,
            'shortcut' => isset($data['shortcut'])
                ? $this->normalizeShortcut($data['shortcut'])
                : $template->shortcut,
        ]);

        return $template->refresh();
    }

    public function delete(ChannelTemplate $template): void
    {
        $this->assertTemplateWorkspace($template);
        $template->delete();
    }

    public function syncFromMeta(ChannelAccount $account): array
    {
        return $this->providerTemplates->syncFromMeta($account);
    }

    public function createMetaTemplate(
        ChannelAccount $account,
        array $data,
    ): CommunicationProviderTemplate {
        return $this->providerTemplates->createMetaTemplate($account, $data);
    }

    private function assertTemplateWorkspace(ChannelTemplate $template): void
    {
        abort_unless($template->workspace_key === $this->workspace->key(), 404);
    }

    private function normalizeShortcut(string $value): string
    {
        $value = '/'.ltrim(trim($value), '/');

        return strtolower(str_replace(' ', '-', $value));
    }
}
