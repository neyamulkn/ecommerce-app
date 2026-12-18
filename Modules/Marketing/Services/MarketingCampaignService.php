<?php

namespace Modules\Marketing\Services;

use App\Models\CommunicationAccount;
use App\Services\ActivityTimelineService;
use App\Services\CommunicationAccountService;
use App\Services\CommunicationProviderTemplateService;
use App\Services\Queue\QueueDispatchService;
use App\Support\TimezoneDateTime;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\Marketing\Jobs\DispatchMarketingCampaign;
use Modules\Marketing\Models\MarketingAudience;
use Modules\Marketing\Models\MarketingCampaign;
use Modules\Marketing\Models\MarketingEvent;

class MarketingCampaignService
{
    public function __construct(
        private readonly MarketingAudienceService $audiences,
        private readonly ActivityTimelineService $activity,
        private readonly MarketingSettingsService $settings,
        private readonly CommunicationAccountService $communicationAccounts,
        private readonly CommunicationProviderTemplateService $providerTemplates,
        private readonly MarketingMessageContentService $messages,
    ) {}

    public function paginate(array $filters): LengthAwarePaginator
    {
        $sort = (string) ($filters['sort'] ?? 'updated_desc');

        return MarketingCampaign::query()->with(['audience:id,name,estimated_count', 'channels'])
            ->withCount([
                'recipients as queued_count' => fn ($query) => $query->where('status', 'queued'),
                'recipients as pending_count' => fn ($query) => $query->whereIn('status', ['pending', 'batched']),
                'events as opened_count' => fn ($query) => $query->where('event_type', 'opened'),
                'events as clicked_count' => fn ($query) => $query->where('event_type', 'clicked'),
                'events as replied_count' => fn ($query) => $query->where('event_type', 'replied'),
            ])
            ->when($filters['search'] ?? null, fn ($q, string $value) => $q->where('name', 'like', "%{$value}%"))
            ->when($filters['status'] ?? null, fn ($q, string $value) => $q->where('status', $value))
            ->when($filters['channel'] ?? null, fn ($q, string $value) => $q->whereHas('channels', fn ($channel) => $channel->where('channel', $value)))
            ->when($sort === 'name', fn ($q) => $q->orderBy('name'))
            ->when($sort === 'scheduled', fn ($q) => $q->orderByRaw('scheduled_at is null')->orderBy('scheduled_at'))
            ->when($sort === 'oldest', fn ($q) => $q->oldest())
            ->when(! in_array($sort, ['name', 'scheduled', 'oldest'], true), fn ($q) => $q->latest('updated_at'))
            ->paginate(min(max((int) ($filters['per_page'] ?? 20), 1), 100));
    }

    public function summary(): array
    {
        $campaigns = MarketingCampaign::query();

        return [
            'total_campaigns' => (clone $campaigns)->count(),
            'active_campaigns' => (clone $campaigns)->whereIn('status', ['scheduled', 'queued', 'processing'])->count(),
            'planned_reach' => (int) MarketingCampaign::query()
                ->leftJoin('marketing_audiences as audiences', 'audiences.id', '=', 'marketing_campaigns.audience_id')
                ->sum(DB::raw('case when marketing_campaigns.recipient_count > 0 then marketing_campaigns.recipient_count else coalesce(audiences.estimated_count, 0) end')),
            'recipients_sent' => (int) (clone $campaigns)->sum('sent_count'),
            'email_opens' => MarketingEvent::query()->where('event_type', 'opened')->count(),
        ];
    }

    public function meta(): array
    {
        $marketingSettings = $this->settings->all();
        $now = now();
        $sendNowAt = $this->settings->nextAllowedAt($now->copy());

        return [
            'channels' => collect(['email' => 'Email', 'sms' => 'SMS', 'whatsapp' => 'WhatsApp'])
                ->map(fn (string $label, string $channel): array => [
                    'channel' => $channel,
                    'label' => $label,
                    'configured' => $this->isChannelReady($channel),
                ])->values()->all(),
            'safeguards' => [
                'daily_frequency_limit' => $this->settings->dailyFrequencyLimit(),
                'operating_days' => data_get($marketingSettings, 'sending.operating_days', range(1, 7)),
                'sending_hours_enabled' => (bool) data_get($marketingSettings, 'sending.sending_hours_enabled', true),
                'sending_hours_start' => data_get($marketingSettings, 'sending.sending_hours_start', '09:00'),
                'sending_hours_end' => data_get($marketingSettings, 'sending.sending_hours_end', '21:00'),
                'timezone' => business_timezone(),
                'send_now_at' => $sendNowAt->greaterThan($now->copy()->addSecond())
                    ? $sendNowAt->toISOString()
                    : null,
            ],
            'campaign_defaults' => [
                'tracking' => [
                    'email_opens_enabled' => (bool) data_get(
                        $marketingSettings,
                        'tracking.email_opens_enabled',
                        true,
                    ),
                    'link_clicks_enabled' => (bool) data_get(
                        $marketingSettings,
                        'tracking.link_clicks_enabled',
                        true,
                    ),
                ],
                'email' => [
                    'unsubscribe_enabled' => (bool) data_get(
                        $marketingSettings,
                        'email.unsubscribe_enabled',
                        false,
                    ),
                    'unsubscribe_message' => data_get(
                        $marketingSettings,
                        'email.unsubscribe_message',
                    ),
                    'unsubscribe_link_label' => data_get(
                        $marketingSettings,
                        'email.unsubscribe_link_label',
                    ),
                ],
            ],
            'sender_accounts' => $this->communicationAccounts->list()
                ->where('is_active', true)
                ->where('health_status', '!=', 'failed')
                ->map(fn ($account): array => [
                    'id' => $account->id,
                    'label' => $account->label,
                    'channel' => $account->channel,
                    'provider' => $account->provider,
                    'is_default' => $account->is_default_marketing,
                    'health_status' => $account->health_status,
                ])->values()->all(),
            'provider_templates' => $this->providerTemplates->approvedOptions('whatsapp')
                ->map(fn ($template): array => [
                    'id' => $template->id,
                    'account_id' => $template->communication_account_id,
                    'name' => $template->name,
                    'language' => $template->language,
                    'category' => $template->category,
                    'parameter_format' => $template->parameter_format,
                    'variables' => $template->variables ?? [],
                    'body' => $template->body,
                    'external_template_id' => $template->external_template_id,
                ])
                ->values()
                ->all(),
            'audience_sources' => $this->audiences->sources(),
        ];
    }

    public function save(array $data, ?MarketingCampaign $campaign, int $userId): MarketingCampaign
    {
        $audience = MarketingAudience::find($data['audience_id'] ?? null);
        if (($audience?->filters['source'] ?? '') === 'newsletter' && data_get($data, 'channels.0.channel') !== 'email') {
            throw ValidationException::withMessages(['channels' => 'Newsletter subscribers can receive email campaigns only.']);
        }
        if (! empty($data['scheduled_at'])) {
            $data['scheduled_at'] = TimezoneDateTime::toUtc(
                $data['scheduled_at'],
                $data['scheduled_timezone'] ?? null,
            );

            if (! $data['scheduled_at']->isFuture()) {
                throw ValidationException::withMessages([
                    'scheduled_at' => 'Choose a scheduled date and time in the future.',
                ]);
            }
        }
        unset($data['scheduled_timezone'], $data['start_mode']);

        return DB::transaction(function () use ($data, $campaign, $userId): MarketingCampaign {
            $campaign ??= new MarketingCampaign(['public_id' => (string) Str::uuid(), 'created_by' => $userId]);
            abort_if($campaign->exists && ! in_array($campaign->status, ['draft', 'paused'], true), 422, 'Only draft or paused campaigns can be edited.');
            $channels = collect($data['channels'])
                ->map(function (array $channel, int $index): array {
                    if ($channel['channel'] !== 'email') {
                        return $channel;
                    }

                    $channel['content'] = $this->messages->sanitizeEmailHtml($channel['content']);

                    if ($this->messages->toPlainText($channel['content']) === '') {
                        throw ValidationException::withMessages([
                            "channels.{$index}.content" => 'Write an email message before saving the campaign.',
                        ]);
                    }

                    return $channel;
                })
                ->all();
            $selectedChannel = $channels[0]['channel'];
            $senderAccountId = data_get($data, "tracking.sender_accounts.{$selectedChannel}");
            data_set(
                $data,
                'tracking.sender_accounts',
                $senderAccountId ? [$selectedChannel => $senderAccountId] : [],
            );
            $tracking = (array) ($data['tracking'] ?? []);
            unset($tracking['resolved_sender_accounts'], $tracking['sender_error']);
            $data['tracking'] = $tracking;
            unset($data['channels']);
            $campaign->fill($data);
            $campaign->updated_by = $userId;
            $campaign->status = 'draft';
            $campaign->save();
            $campaign->channels()->delete();
            $campaign->channels()->createMany(collect($channels)->map(fn (array $channel) => [...$channel, 'is_enabled' => true])->all());

            $this->activity->record(
                eventKey: $campaign->wasRecentlyCreated ? 'marketing.campaign_created' : 'marketing.campaign_updated',
                subject: $campaign,
                moduleKey: 'marketing',
                description: $campaign->name,
                userId: $userId,
                newValues: $campaign->only(['name', 'objective', 'audience_id', 'scheduled_at']),
            );

            return $campaign->load(['audience', 'channels']);
        });
    }

    public function launch(MarketingCampaign $campaign, int $userId): MarketingCampaign
    {
        if (($campaign->audience?->filters['source'] ?? '') === 'newsletter') {
            abort_if($campaign->channels()->where('is_enabled', true)->where('channel', '!=', 'email')->exists(), 422, 'Newsletter subscribers can receive email campaigns only.');
        }
        abort_unless(in_array($campaign->status, ['draft', 'paused', 'scheduled'], true), 422, 'This campaign cannot be launched again.');
        abort_if(
            $campaign->status === 'draft' && $campaign->scheduled_at?->isPast(),
            422,
            'The scheduled time has passed. Clear it to start at the next available time, or choose a future time.'
        );
        abort_unless($campaign->channels()->where('is_enabled', true)->count() === 1, 422, 'Choose exactly one campaign channel.');
        abort_if($campaign->channels()->where('channel', 'whatsapp')->where('is_enabled', true)->where(function ($query): void {
            $query->whereNull('template_key')->orWhere('template_key', '');
        })->exists(), 422, 'Choose an approved Meta template for the WhatsApp campaign.');

        $unconfigured = $campaign->channels()->where('is_enabled', true)->pluck('channel')
            ->reject(fn (string $channel): bool => $this->isChannelReady($channel))
            ->values();
        abort_if($unconfigured->isNotEmpty(), 422, 'Configure the selected channel(s) before launch: '.$unconfigured->implode(', ').'.');

        $sender = $this->lockSender($campaign);
        abort_unless($sender, 422, 'The campaign sender is unavailable. Check the sender connection and try again.');

        $requestedAt = $campaign->status === 'paused' && $campaign->scheduled_at?->isPast()
            ? now()
            : ($campaign->scheduled_at ?? now());
        $senderAvailableAt = $this->communicationAccounts->nextMarketingAvailableAt($sender);
        if ($senderAvailableAt->greaterThan($requestedAt)) {
            $requestedAt = $senderAvailableAt;
        }
        $allowedAt = $this->settings->nextAllowedAt(
            $requestedAt->copy(),
            $campaign->sending_schedule,
        );
        $scheduled = $allowedAt->isFuture();
        $campaign->update(['status' => $scheduled ? 'scheduled' : 'queued', 'scheduled_at' => $scheduled ? $allowedAt : $campaign->scheduled_at]);

        if (! $scheduled) {
            try {
                QueueDispatchService::dispatch(
                    feature: 'marketing_campaign',
                    job: new DispatchMarketingCampaign($campaign->id),
                    createdBy: $userId,
                    allowSyncFallback: false,
                );
            } catch (\Throwable $exception) {
                $campaign->update(['status' => 'draft']);
                abort(422, $exception->getMessage());
            }
        }

        $this->activity->record('marketing.campaign_launched', $campaign, moduleKey: 'marketing', description: $campaign->name, userId: $userId);

        return $campaign->refresh()->load(['audience', 'channels']);
    }

    public function lockSender(MarketingCampaign $campaign): ?CommunicationAccount
    {
        $campaign->loadMissing('channels');
        $channel = $campaign->channels->firstWhere('is_enabled', true)?->channel;

        if (! $channel) {
            return null;
        }

        $tracking = (array) $campaign->tracking;
        $existingId = (int) data_get($tracking, "resolved_sender_accounts.{$channel}");
        $selectedId = (int) data_get($tracking, "sender_accounts.{$channel}");
        $sender = $this->communicationAccounts->resolveCampaignSender(
            $channel,
            ($existingId ?: $selectedId) ?: null,
        );

        if (! $sender) {
            return null;
        }

        data_set($tracking, "resolved_sender_accounts.{$channel}", $sender->id);
        unset($tracking['sender_error']);
        $campaign->update(['tracking' => $tracking]);

        return $sender;
    }

    public function pause(MarketingCampaign $campaign, int $userId): MarketingCampaign
    {
        abort_unless(in_array($campaign->status, ['scheduled', 'queued', 'processing'], true), 422, 'Only an active campaign can be paused.');
        DB::transaction(function () use ($campaign): void {
            $campaign->update(['status' => 'paused']);
            $campaign->recipients()
                ->where('status', 'batched')
                ->update([
                    'status' => 'pending',
                    'queued_at' => null,
                ]);
        });
        $this->activity->record('marketing.campaign_paused', $campaign, moduleKey: 'marketing', description: $campaign->name, userId: $userId);

        return $campaign->refresh()->load(['audience', 'channels']);
    }

    public function duplicate(MarketingCampaign $campaign, int $userId): MarketingCampaign
    {
        return DB::transaction(function () use ($campaign, $userId): MarketingCampaign {
            $copy = $campaign->replicate([
                'public_id', 'status', 'scheduled_at', 'started_at', 'completed_at', 'recipient_count',
                'sent_count', 'failed_count', 'created_by', 'updated_by',
            ]);
            $copy->public_id = (string) Str::uuid();
            $copy->name = Str::limit($campaign->name.' (Copy)', 150, '');
            $copy->status = 'draft';
            $copy->scheduled_at = null;
            $copy->started_at = null;
            $copy->completed_at = null;
            $copy->recipient_count = 0;
            $copy->sent_count = 0;
            $copy->failed_count = 0;
            $tracking = (array) $copy->tracking;
            unset($tracking['resolved_sender_accounts'], $tracking['sender_error'], $tracking['queue_error']);
            $copy->tracking = $tracking;
            $copy->created_by = $userId;
            $copy->updated_by = $userId;
            $copy->save();

            $campaign->loadMissing('channels');
            $copy->channels()->createMany($campaign->channels->map(fn ($channel): array => [
                'channel' => $channel->channel,
                'subject' => $channel->subject,
                'content' => $channel->content,
                'template_key' => $channel->template_key,
                'configuration' => $channel->configuration,
                'is_enabled' => $channel->is_enabled,
            ])->all());

            $this->activity->record('marketing.campaign_duplicated', $copy, moduleKey: 'marketing', description: $copy->name, userId: $userId);

            return $copy->load(['audience', 'channels']);
        });
    }

    public function snapshotRecipients(MarketingCampaign $campaign): int
    {
        if ($campaign->recipients()->exists()) {
            return $campaign->recipients()->count();
        }

        $audience = $campaign->audience;
        abort_if(! $audience, 422, 'Campaign audience is unavailable.');

        $filters = $audience->filters ?? [];
        $source = $filters['source'] ?? 'customers';
        $columns = $source === 'newsletter' ? ['id', 'name', 'email'] : ($source === 'crm'
            ? ['id', 'customer_id', 'name', 'email', 'phone', 'whatsapp_number']
            : ['id', 'name', 'email', 'phone', 'whatsapp_number']);
        $count = 0;
        $this->audiences->recipientQuery($filters)->select($columns)
            ->chunkById(500, function ($recipients) use ($campaign, $source, &$count): void {
                $now = now();
                $rows = $recipients->map(fn ($recipient) => [
                    'campaign_id' => $campaign->id,
                    'customer_id' => $source === 'newsletter' ? null : ($source === 'crm' ? $recipient->customer_id : $recipient->id),
                    'source_type' => $source,
                    'source_id' => $recipient->id,
                    'tracking_token' => (string) Str::uuid(),
                    'name' => $recipient->name,
                    'email' => $recipient->email,
                    'phone' => $source === 'newsletter' ? null : $recipient->phone,
                    'whatsapp_number' => $source === 'newsletter' ? null : $recipient->whatsapp_number,
                    'status' => 'pending',
                    'created_at' => $now,
                    'updated_at' => $now,
                ])->all();
                DB::table('marketing_campaign_recipients')->insertOrIgnore($rows);
                $count += count($rows);
            });

        $campaign->update(['recipient_count' => $count]);

        return $count;
    }

    private function isChannelReady(string $channel): bool
    {
        return $this->communicationAccounts->hasReady($channel, 'marketing');
    }
}
