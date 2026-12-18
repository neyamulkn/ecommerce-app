<?php

namespace Modules\Conversations\Services;

use App\Contracts\Inbox\WorkspaceContext;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Modules\Conversations\Channels\ChannelManager;
use Modules\Conversations\Models\ChannelAccount;
use RuntimeException;
use Throwable;

class ChannelAccountService
{
    public function __construct(
        private readonly ChannelManager $channels,
        private readonly WorkspaceContext $workspace,
    ) {}

    public function list(array $filters = []): LengthAwarePaginator
    {
        return $this->accounts()
            ->when($filters['search'] ?? null, function ($query, $search): void {
                $query->where(function ($nested) use ($search): void {
                    $nested->where('label', 'like', "%{$search}%")
                        ->orWhere('external_id', 'like', "%{$search}%");
                });
            })
            ->forChannel($filters['channel'] ?? null)
            ->orderByDesc('is_default_transactional')
            ->orderBy('label')
            ->paginate(min(100, max(5, (int) ($filters['per_page'] ?? 15))));
    }

    public function create(array $data, ?int $userId = null): ChannelAccount
    {
        return DB::transaction(function () use ($data, $userId): ChannelAccount {
            $channel = (string) $data['channel'];
            $isDefault = (bool) ($data['is_default'] ?? false);

            if ($isDefault) {
                $this->accounts()->where('channel', $channel)->update(['is_default_transactional' => false]);
            }

            $account = ChannelAccount::create([
                ...$data,
                'workspace_key' => $this->workspace->key(),
                'provider' => $this->providerFor($channel),
                'status' => 'inactive',
                'is_default' => $isDefault,
                'created_by' => $userId,
                'updated_by' => $userId,
            ]);

            if ($this->accounts()->where('channel', $channel)->where('is_default_transactional', true)->doesntExist()) {
                $account->update(['is_default' => true]);
            }

            return $account->refresh();
        });
    }

    public function update(ChannelAccount $account, array $data, ?int $userId = null): ChannelAccount
    {
        $this->assertWorkspace($account);

        return DB::transaction(function () use ($account, $data, $userId): ChannelAccount {
            if (! empty($data['is_default'])) {
                $this->accounts()
                    ->where('channel', $account->channel)
                    ->whereKeyNot($account->getKey())
                    ->update(['is_default_transactional' => false]);
            }

            $account->update([...$data, 'updated_by' => $userId]);

            return $account->refresh();
        });
    }

    public function delete(ChannelAccount $account): void
    {
        $this->assertWorkspace($account);
        $siblings = $this->accounts()->where('channel', $account->channel)->whereKeyNot($account->getKey());

        if ($account->is_default && $siblings->doesntExist()) {
            throw new RuntimeException('Cannot delete the only channel account. Add another account first.');
        }

        if ($account->is_default) {
            throw new RuntimeException('Cannot delete the default account. Set another account as default first.');
        }

        $account->delete();
    }

    public function testConnection(ChannelAccount $account): array
    {
        $this->assertWorkspace($account);

        try {
            $result = $this->channels->forAccount($account)->verifyConnection($account);
        } catch (Throwable $exception) {
            $account->update(['status' => 'invalid_token', 'last_error' => $exception->getMessage()]);

            return ['success' => false, 'message' => $exception->getMessage()];
        }

        if (! ($result['ok'] ?? false)) {
            $account->update([
                'status' => 'invalid_token',
                'last_error' => $result['message'] ?? 'Connection failed.',
            ]);

            return ['success' => false, 'message' => $result['message'] ?? 'Connection failed.'];
        }

        $account->update([
            'status' => 'active',
            'last_verified_at' => now(),
            'last_error' => null,
            'display_phone_number' => $result['display_phone_number'] ?? $account->display_phone_number,
        ]);

        return ['success' => true, 'message' => $result['message'] ?? 'Connection verified.', 'data' => $result['details'] ?? []];
    }

    public function verifyWebhook(ChannelAccount $account): array
    {
        $this->assertWorkspace($account);

        try {
            $result = $this->channels->forAccount($account)->verifyWebhookSubscription($account);
        } catch (Throwable $exception) {
            return $this->recordWebhookFailure($account, $exception->getMessage());
        }

        if (! ($result['ok'] ?? false)) {
            return $this->recordWebhookFailure($account, (string) ($result['message'] ?? 'Webhook subscription check failed.'));
        }

        $account->update([
            'webhook_status' => 'verified',
            'webhook_verified_at' => now(),
            'webhook_last_error' => null,
        ]);

        return ['success' => true, 'message' => (string) ($result['message'] ?? 'Webhook subscription verified.')];
    }

    public function getDefault(): ?ChannelAccount
    {
        return $this->accounts()->active()->default()->first()
            ?? $this->accounts()->default()->first();
    }

    private function accounts(): Builder
    {
        return ChannelAccount::query()
            ->where('workspace_key', $this->workspace->key())
            ->whereIn('channel', ['whatsapp', 'messenger', 'instagram']);
    }

    private function assertWorkspace(ChannelAccount $account): void
    {
        abort_unless($account->workspace_key === $this->workspace->key(), 404);
    }

    private function recordWebhookFailure(ChannelAccount $account, string $message): array
    {
        $account->update(['webhook_status' => 'failed', 'webhook_last_error' => $message]);

        return ['success' => false, 'message' => $message];
    }

    private function providerFor(string $channel): string
    {
        return in_array($channel, ['whatsapp', 'messenger', 'instagram'], true)
            ? 'meta_cloud'
            : $channel;
    }
}
