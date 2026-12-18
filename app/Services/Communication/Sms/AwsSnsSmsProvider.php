<?php

namespace App\Services\Communication\Sms;

use App\Exceptions\RetryableDeliveryException;
use App\Services\Communication\ProviderField;
use App\Services\Communication\ProviderRequestException;
use Aws\Exception\AwsException;
use Aws\Sns\SnsClient;

class AwsSnsSmsProvider extends AbstractSmsProvider
{
    public function key(): string
    {
        return 'aws_sns';
    }

    public function label(): string
    {
        return 'Amazon SNS';
    }

    public function description(): string
    {
        return 'SMS through your AWS account.';
    }

    public function docsUrl(): ?string
    {
        return 'https://docs.aws.amazon.com/sns/latest/dg/sms_publish-to-phone.html';
    }

    public function fields(): array
    {
        return [
            ProviderField::text('access_key_id', 'Access key ID', true),
            ProviderField::secret('secret_access_key', 'Secret access key'),
            ProviderField::text('region', 'Region', true, ['default' => 'us-east-1', 'placeholder' => 'us-east-1']),
            ProviderField::text('sender_id', 'Sender ID', false, ['help' => 'Alphanumeric sender ID, where your destination country supports it.']),
            ProviderField::select('sms_type', 'Message type', ['Transactional' => 'Transactional', 'Promotional' => 'Promotional'], 'Transactional'),
        ];
    }

    public function send(array $config, string $to, string $message): ?string
    {
        $this->requireConfig($config, ['access_key_id', 'secret_access_key', 'region']);
        $attributes = [
            'AWS.SNS.SMS.SMSType' => ['DataType' => 'String', 'StringValue' => $config['sms_type'] ?? 'Transactional'],
        ];

        if (filled($config['sender_id'] ?? null)) {
            $attributes['AWS.SNS.SMS.SenderID'] = ['DataType' => 'String', 'StringValue' => (string) $config['sender_id']];
        }

        $result = $this->call(fn () => $this->client($config)->publish([
            'PhoneNumber' => $to,
            'Message' => $message,
            'MessageAttributes' => $attributes,
        ]));

        return $result['MessageId'] ?? null;
    }

    public function verify(array $config): void
    {
        $this->requireConfig($config, ['access_key_id', 'secret_access_key', 'region']);
        $this->call(fn () => $this->client($config)->getSMSAttributes());
    }

    private function client(array $config): SnsClient
    {
        return new SnsClient([
            'version' => '2010-03-31',
            'region' => $config['region'],
            'credentials' => ['key' => $config['access_key_id'], 'secret' => $config['secret_access_key']],
        ]);
    }

    private function call(callable $request): mixed
    {
        try {
            return $request();
        } catch (AwsException $exception) {
            $message = $this->label().': '.($exception->getAwsErrorMessage() ?: $exception->getMessage());
            $status = (int) $exception->getStatusCode();

            throw $status === 429 || $status >= 500 || $exception->getAwsErrorCode() === 'Throttling'
                ? new RetryableDeliveryException($message)
                : new ProviderRequestException($message);
        }
    }
}
