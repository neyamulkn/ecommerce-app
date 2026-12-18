<?php

namespace App\Services\Communication\Email;

use App\Services\Communication\Contracts\EmailProvider;
use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Aws\Exception\AwsException;
use Aws\Ses\SesClient;

class SesEmailProvider implements EmailProvider
{
    public function key(): string
    {
        return 'ses';
    }

    public function label(): string
    {
        return 'Amazon SES';
    }

    public function description(): string
    {
        return 'Low-cost, high-volume email through your AWS account.';
    }

    public function docsUrl(): ?string
    {
        return 'https://docs.aws.amazon.com/ses/latest/dg/setting-up.html';
    }

    public function fields(): array
    {
        return [
            ProviderField::text('access_key_id', 'Access key ID', true),
            ProviderField::secret('secret_access_key', 'Secret access key'),
            ProviderField::text('region', 'Region', true, ['default' => 'us-east-1', 'placeholder' => 'us-east-1']),
            ...ProviderField::emailSender(),
        ];
    }

    public function mailerConfig(array $config): array
    {
        return [
            'transport' => 'ses',
            'key' => $config['access_key_id'] ?? null,
            'secret' => $config['secret_access_key'] ?? null,
            'region' => $config['region'] ?? 'us-east-1',
        ];
    }

    public function verify(array $config): void
    {
        foreach (['access_key_id', 'secret_access_key', 'region', 'from_address'] as $key) {
            throw_unless(filled($config[$key] ?? null), new ProviderRequestException('Amazon SES '.str($key)->headline()->lower().' is required.'));
        }

        try {
            (new SesClient([
                'version' => 'latest',
                'region' => $config['region'],
                'credentials' => ['key' => $config['access_key_id'], 'secret' => $config['secret_access_key']],
            ]))->getSendQuota();
        } catch (AwsException $exception) {
            throw new ProviderRequestException('Amazon SES: '.($exception->getAwsErrorMessage() ?: $exception->getMessage()));
        }
    }
}
