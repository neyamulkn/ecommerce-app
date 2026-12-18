<?php

namespace Modules\Marketing\Http\Requests;

use App\Contracts\Inbox\WorkspaceContext;
use App\Models\CommunicationProviderTemplate;
use App\Services\WhatsAppTemplateParameterService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveCampaignRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $workspaceKey = app(WorkspaceContext::class)->key();
        $accountExists = fn (string $channel) => Rule::exists('communication_accounts', 'id')
            ->where(fn ($query) => $query
                ->where('workspace_key', $workspaceKey)
                ->where('channel', $channel)
                ->where('is_active', true)
                ->whereNull('deleted_at'));

        return [
            'name' => ['required', 'string', 'max:150'],
            'objective' => ['required', Rule::in([
                'promotion', 'announcement', 're_engagement', 'newsletter', 'reminder', 'custom',
            ])],
            'audience_id' => ['required', 'exists:marketing_audiences,id'],
            'start_mode' => ['nullable', Rule::in(['asap', 'scheduled'])],
            'scheduled_at' => ['nullable', 'required_if:start_mode,scheduled', 'date_format:Y-m-d\TH:i'],
            'scheduled_timezone' => ['nullable', 'required_with:scheduled_at', 'string', 'max:80', 'timezone:all'],
            'daily_recipient_limit' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'hourly_recipient_limit' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'sending_schedule' => ['required', 'array'],
            'sending_schedule.operating_days' => ['required', 'array', 'min:1', 'max:7'],
            'sending_schedule.operating_days.*' => ['required', 'integer', 'between:1,7', 'distinct'],
            'sending_schedule.sending_hours_enabled' => ['required', 'boolean'],
            'sending_schedule.sending_hours_start' => [
                'nullable', 'required_if:sending_schedule.sending_hours_enabled,true', 'date_format:H:i',
            ],
            'sending_schedule.sending_hours_end' => [
                'nullable',
                'required_if:sending_schedule.sending_hours_enabled,true',
                'date_format:H:i',
                'different:sending_schedule.sending_hours_start',
            ],
            'tracking' => ['nullable', 'array'],
            'tracking.sender_accounts' => ['nullable', 'array'],
            'tracking.sender_accounts.email' => ['nullable', 'integer', $accountExists('email')],
            'tracking.sender_accounts.sms' => ['nullable', 'integer', $accountExists('sms')],
            'tracking.sender_accounts.whatsapp' => ['nullable', 'integer', $accountExists('whatsapp')],
            'channels' => ['required', 'array', 'size:1'],
            'channels.*.channel' => ['required', 'distinct', Rule::in(['email', 'sms', 'whatsapp'])],
            'channels.*.subject' => [
                'nullable', 'required_if:channels.*.channel,email', 'string', 'max:200',
            ],
            'channels.*.content' => ['required', 'string', 'max:20000'],
            'channels.*.template_key' => [
                'nullable', 'required_if:channels.*.channel,whatsapp', 'string', 'max:150',
            ],
            'channels.*.configuration' => ['nullable', 'array'],
            'channels.*.configuration.track_opens' => ['nullable', 'boolean'],
            'channels.*.configuration.track_clicks' => ['nullable', 'boolean'],
            'channels.*.configuration.unsubscribe_enabled' => ['nullable', 'boolean'],
            'channels.*.configuration.unsubscribe_message' => ['nullable', 'string', 'max:200'],
            'channels.*.configuration.unsubscribe_link_label' => ['nullable', 'string', 'max:60'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            $channel = (array) data_get($this->all(), 'channels.0', []);

            if (($channel['channel'] ?? null) !== 'whatsapp' || empty($channel['template_key'])) {
                return;
            }

            $accountId = data_get($this->all(), 'tracking.sender_accounts.whatsapp');
            $template = CommunicationProviderTemplate::query()
                ->select(['parameter_format', 'body'])
                ->where('workspace_key', app(WorkspaceContext::class)->key())
                ->where('channel', 'whatsapp')
                ->where('category', 'marketing')
                ->where('name', $channel['template_key'])
                ->where('status', 'approved')
                ->where('is_quick_reply', false)
                ->when($accountId, fn ($query) => $query->where('communication_account_id', $accountId))
                ->first();

            if (! $template) {
                $validator->errors()->add('channels.0.template_key', 'Choose an approved template for the selected WhatsApp sender.');

                return;
            }

            $parameters = app(WhatsAppTemplateParameterService::class);
            try {
                $variableCount = count($parameters->variableKeys(
                    (string) $template->body,
                    (string) $template->parameter_format,
                ));
            } catch (\RuntimeException) {
                $variableCount = 0;
            }

            if ($variableCount !== 1) {
                $validator->errors()->add(
                    'channels.0.template_key',
                    'Marketing templates must contain exactly one body variable for the personalized campaign message.'
                );
            }
        }];
    }
}
