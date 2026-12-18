<?php

namespace App\Services;

use App\Models\CommunicationAccount;
use App\Models\CommunicationProviderTemplate;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class WhatsAppTemplateMessageService
{
    public function __construct(
        private readonly CommunicationAccountService $accounts,
        private readonly WhatsAppTemplateParameterService $parameters,
    ) {}

    public function send(
        CommunicationAccount $account,
        CommunicationProviderTemplate $template,
        string $recipient,
        array $values,
    ): ?string {
        if (! $account->is_active
            || $account->channel !== 'whatsapp'
            || $account->provider !== 'meta_cloud') {
            throw new RuntimeException('An active Meta WhatsApp account is required.');
        }

        if ($template->communication_account_id !== $account->id
            || $template->status !== 'approved'
            || $template->is_quick_reply) {
            throw new RuntimeException('The selected WhatsApp template is not available for this account.');
        }

        $settings = $this->accounts->runtimeConfig($account);
        $phoneNumberId = trim((string) ($settings['phone_number_id'] ?? ''));
        $accessToken = trim((string) ($settings['access_token'] ?? ''));
        $recipient = preg_replace('/\D/', '', $recipient);

        if ($phoneNumberId === '' || $accessToken === '' || $recipient === '') {
            throw new RuntimeException('WhatsApp sender credentials or recipient are incomplete.');
        }

        $format = $this->parameters->normalizeFormat(
            $template->parameter_format,
            (string) $template->body,
        );
        $keys = $this->parameters->variableKeys((string) $template->body, $format);

        if ($format === WhatsAppTemplateParameterService::NAMED
            && array_is_list($values)
            && count($values) === count($keys)) {
            $values = array_combine($keys, $values) ?: [];
        }

        $parameters = $this->parameters->sendParameters(
            (string) $template->body,
            $values,
            $format,
        );
        $components = $parameters === []
            ? []
            : [['type' => 'body', 'parameters' => $parameters]];

        if ($template->category === 'authentication' && $parameters !== []) {
            $components[] = [
                'type' => 'button',
                'sub_type' => 'url',
                'index' => '0',
                'parameters' => [[
                    'type' => 'text',
                    'text' => (string) $parameters[0]['text'],
                ]],
            ];
        }

        $templatePayload = [
            'name' => $template->name,
            'language' => [
                'code' => $template->language
                    ?: (string) ($settings['language'] ?? 'en_US'),
            ],
        ];

        if ($components !== []) {
            $templatePayload['components'] = $components;
        }

        $apiVersion = (string) (
            $settings['api_version'] ?? config('services.meta.graph_api_version', 'v23.0')
        );
        $response = Http::withToken($accessToken)
            ->timeout(20)
            ->post(
                "https://graph.facebook.com/{$apiVersion}/{$phoneNumberId}/messages",
                [
                    'messaging_product' => 'whatsapp',
                    'to' => $recipient,
                    'type' => 'template',
                    'template' => $templatePayload,
                ],
            );

        if ($response->failed()) {
            throw new RuntimeException((string) data_get(
                $response->json(),
                'error.message',
                'WhatsApp rejected the message.',
            ));
        }

        return data_get($response->json(), 'messages.0.id');
    }
}
