<?php

namespace App\Services;

use App\Contracts\Inbox\WorkspaceContext;
use App\Models\CommunicationAccount;
use App\Models\CommunicationProviderTemplate;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class CommunicationProviderTemplateService
{
    public function __construct(
        private readonly WorkspaceContext $workspace,
        private readonly CommunicationAccountService $accounts,
        private readonly WhatsAppTemplateParameterService $parameters,
    ) {}

    public function paginate(array $filters): LengthAwarePaginator
    {
        $status = (string) ($filters['status'] ?? 'approved');
        $search = trim((string) ($filters['search'] ?? ''));

        return CommunicationProviderTemplate::query()
            ->select([
                'id',
                'workspace_key',
                'communication_account_id',
                'channel',
                'provider',
                'name',
                'category',
                'language',
                'parameter_format',
                'status',
                'rejection_reason',
                'external_template_id',
                'body',
                'variables',
                'components',
                'last_synced_at',
                'is_quick_reply',
                'shortcut',
            ])
            ->with('account:id,label')
            ->where('workspace_key', $this->workspace->key())
            ->when(
                filled($filters['channel'] ?? null),
                fn ($query) => $query->where('channel', $filters['channel'])
            )
            ->when(
                filled($filters['account_id'] ?? null),
                fn ($query) => $query->where(
                    'communication_account_id',
                    $filters['account_id'],
                )
            )
            ->when($status !== 'all', fn ($query) => $query->where('status', $status))
            ->when(
                $search !== '',
                fn ($query) => $query->where(function ($nested) use ($search): void {
                    $nested->where('name', 'like', "%{$search}%")
                        ->orWhere('body', 'like', "%{$search}%");
                })
            )
            ->orderBy('name')
            ->orderBy('language')
            ->paginate(min(max((int) ($filters['per_page'] ?? 30), 1), 100));
    }

    public function approvedOptions(
        string $channel,
        ?int $accountId = null,
    ): Collection {
        return CommunicationProviderTemplate::query()
            ->select([
                'id',
                'communication_account_id',
                'channel',
                'provider',
                'name',
                'category',
                'language',
                'parameter_format',
                'body',
                'variables',
                'external_template_id',
            ])
            ->where('workspace_key', $this->workspace->key())
            ->where('channel', $channel)
            ->whereHas('account', fn ($query) => $query->where('is_active', true))
            ->approved()
            ->when(
                $accountId,
                fn ($query) => $query->where(
                    'communication_account_id',
                    $accountId,
                )
            )
            ->orderBy('name')
            ->orderBy('language')
            ->get();
    }

    public function syncFromMeta(CommunicationAccount $account): array
    {
        $config = $this->whatsAppConfig($account);
        $businessAccountId = (string) ($config['business_account_id'] ?? '');

        if ($businessAccountId === '') {
            throw new RuntimeException('The WhatsApp Business Account ID is required.');
        }

        $response = Http::withToken($config['access_token'])
            ->timeout(20)
            ->retry(2, 250)
            ->get(
                "https://graph.facebook.com/{$config['api_version']}/{$businessAccountId}/message_templates",
                [
                    'fields' => 'id,name,category,language,parameter_format,status,components,rejected_reason',
                    'limit' => 100,
                ],
            );

        if ($response->failed()) {
            throw new RuntimeException(
                data_get(
                    $response->json(),
                    'error.message',
                    'Unable to fetch templates from Meta.',
                )
            );
        }

        $now = now();
        $rows = collect((array) $response->json('data', []))
            ->filter(
                fn (mixed $remote): bool => is_array($remote)
                    && filled($remote['name'] ?? null)
            )
            ->map(function (array $remote) use ($account, $now): array {
                $components = is_array($remote['components'] ?? null)
                    ? $remote['components']
                    : [];
                $category = strtolower((string) ($remote['category'] ?? 'utility'));
                $authentication = $category === 'authentication';
                $body = $this->extractBody($components);
                if ($authentication && blank($body)) {
                    $body = '{{1}} is your verification code.';
                }
                $format = $authentication
                    ? WhatsAppTemplateParameterService::POSITIONAL
                    : $this->parameters->normalizeFormat(
                        $remote['parameter_format'] ?? null,
                        (string) $body,
                    );

                return [
                    'workspace_key' => $this->workspace->key(),
                    'communication_account_id' => $account->id,
                    'channel' => 'whatsapp',
                    'provider' => $account->provider,
                    'name' => (string) $remote['name'],
                    'category' => strtolower(
                        (string) ($remote['category'] ?? 'utility')
                    ),
                    'language' => (string) ($remote['language'] ?? 'en_US'),
                    'parameter_format' => $format,
                    'status' => strtolower(
                        (string) ($remote['status'] ?? 'pending')
                    ),
                    'rejection_reason' => $remote['rejected_reason'] ?? null,
                    'external_template_id' => $remote['id'] ?? null,
                    'body' => $body,
                    'variables' => json_encode(
                        $authentication
                            ? ['123456']
                            : $this->parameters->examplesFromComponents(
                                $components,
                                (string) $body,
                                $format,
                            ),
                        JSON_THROW_ON_ERROR,
                    ),
                    'components' => json_encode(
                        $components,
                        JSON_THROW_ON_ERROR,
                    ),
                    'last_synced_at' => $now,
                    'is_quick_reply' => false,
                    'updated_at' => $now,
                    'created_at' => $now,
                ];
            })
            ->values()
            ->all();

        if ($rows !== []) {
            CommunicationProviderTemplate::query()->upsert(
                $rows,
                [
                    'workspace_key',
                    'communication_account_id',
                    'name',
                    'language',
                ],
                [
                    'channel',
                    'provider',
                    'category',
                    'parameter_format',
                    'status',
                    'rejection_reason',
                    'external_template_id',
                    'body',
                    'variables',
                    'components',
                    'last_synced_at',
                    'is_quick_reply',
                    'updated_at',
                ],
            );
        }

        return ['synced' => count($rows)];
    }

    public function createMetaTemplate(
        CommunicationAccount $account,
        array $data,
    ): CommunicationProviderTemplate {
        $config = $this->whatsAppConfig($account);
        $businessAccountId = (string) ($config['business_account_id'] ?? '');

        if ($businessAccountId === '') {
            throw new RuntimeException('The WhatsApp Business Account ID is required.');
        }

        $category = strtoupper((string) $data['category']);
        $authentication = $category === 'AUTHENTICATION';
        $format = $authentication
            ? WhatsAppTemplateParameterService::POSITIONAL
            : $this->parameters->normalizeFormat(
                $data['parameter_format'] ?? null,
                (string) $data['body'],
            );
        $body = $authentication
            ? '{{1}} is your verification code.'
            : (string) $data['body'];
        $examples = $authentication
            ? ['123456']
            : (array) ($data['body_examples'] ?? []);

        if ($authentication) {
            $components = [
                [
                    'type' => 'BODY',
                    'add_security_recommendation' => (bool) ($data['add_security_recommendation'] ?? true),
                ],
                [
                    'type' => 'FOOTER',
                    'code_expiration_minutes' => (int) $data['code_expiration_minutes'],
                ],
                [
                    'type' => 'BUTTONS',
                    'buttons' => [[
                        'type' => 'OTP',
                        'otp_type' => 'COPY_CODE',
                        'text' => 'Copy Code',
                    ]],
                ],
            ];
        } else {
            $components = [
                $this->parameters->bodyComponent(
                    $body,
                    $examples,
                    $format,
                ),
            ];

            if (filled($data['footer'] ?? null)) {
                $components[] = [
                    'type' => 'FOOTER',
                    'text' => $data['footer'],
                ];
            }
        }

        $payload = [
            'name' => $data['name'],
            'language' => $data['language'],
            'category' => $category,
            ...($authentication ? [] : ['parameter_format' => strtoupper($format)]),
            'components' => $components,
        ];
        $response = Http::withToken($config['access_token'])
            ->timeout(20)
            ->post(
                "https://graph.facebook.com/{$config['api_version']}/{$businessAccountId}/message_templates",
                $payload,
            );

        if ($response->failed()) {
            throw new RuntimeException(
                data_get(
                    $response->json(),
                    'error.message',
                    'Meta rejected the template request.',
                )
            );
        }

        return CommunicationProviderTemplate::query()->updateOrCreate(
            [
                'workspace_key' => $this->workspace->key(),
                'communication_account_id' => $account->id,
                'name' => $data['name'],
                'language' => $data['language'],
            ],
            [
                'channel' => 'whatsapp',
                'provider' => $account->provider,
                'category' => strtolower($data['category']),
                'parameter_format' => $format,
                'status' => strtolower(
                    (string) $response->json('status', 'pending')
                ),
                'external_template_id' => $response->json('id'),
                'body' => $body,
                'variables' => $examples,
                'components' => $components,
                'is_quick_reply' => false,
                'last_synced_at' => now(),
            ],
        );
    }

    public function makeDefault(
        CommunicationProviderTemplate $template,
    ): CommunicationAccount {
        $this->assertTemplate($template);

        if ($template->status !== 'approved'
            || $template->is_quick_reply
            || $template->category === 'authentication') {
            throw new RuntimeException(
                'Only an approved non-authentication WhatsApp template can be the default.'
            );
        }

        $account = CommunicationAccount::query()
            ->where('workspace_key', $this->workspace->key())
            ->whereKey($template->communication_account_id)
            ->firstOrFail();

        $account->update([
            'default_provider_template_id' => $template->id,
        ]);

        return $account->refresh();
    }

    public function resolveApproved(
        CommunicationAccount $account,
        ?string $name = null,
    ): ?CommunicationProviderTemplate {
        $this->assertAccount($account);

        return CommunicationProviderTemplate::query()
            ->where('workspace_key', $this->workspace->key())
            ->where('communication_account_id', $account->id)
            ->where('channel', 'whatsapp')
            ->approved()
            ->when(
                filled($name),
                fn ($query) => $query->where('name', $name),
                fn ($query) => $query->whereKey(
                    $account->default_provider_template_id
                )
            )
            ->first();
    }

    public function resolveApprovedById(
        int $templateId,
        ?string $category = null,
    ): ?CommunicationProviderTemplate {
        return CommunicationProviderTemplate::query()
            ->with('account')
            ->where('workspace_key', $this->workspace->key())
            ->where('channel', 'whatsapp')
            ->whereKey($templateId)
            ->approved()
            ->when(
                filled($category),
                fn ($query) => $query->where('category', $category),
            )
            ->first();
    }

    private function whatsAppConfig(CommunicationAccount $account): array
    {
        $this->assertAccount($account);

        $config = $this->accounts->runtimeConfig($account);
        $accessToken = (string) ($config['access_token'] ?? '');

        if ($accessToken === '') {
            throw new RuntimeException('The WhatsApp access token is required.');
        }

        $config['api_version'] = (string) (
            $config['api_version'] ?? config('services.meta.graph_api_version', 'v23.0')
        );

        return $config;
    }

    private function assertAccount(CommunicationAccount $account): void
    {
        abort_unless(
            $account->workspace_key === $this->workspace->key(),
            404,
        );

        if ($account->channel !== 'whatsapp'
            || $account->provider !== 'meta_cloud') {
            throw new RuntimeException(
                'Only a Meta WhatsApp account supports provider templates.'
            );
        }
    }

    private function assertTemplate(
        CommunicationProviderTemplate $template,
    ): void {
        abort_unless(
            $template->workspace_key === $this->workspace->key()
                && $template->channel === 'whatsapp',
            404,
        );
    }

    private function extractBody(array $components): ?string
    {
        foreach ($components as $component) {
            if (strtoupper((string) ($component['type'] ?? '')) === 'BODY') {
                return $component['text'] ?? null;
            }
        }

        return null;
    }
}
