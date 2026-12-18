<?php

namespace App\Services\Communication\Sms;

use App\Services\Communication\Contracts\SmsProvider;
use App\Services\Communication\ProviderRequestException;

abstract class AbstractSmsProvider implements SmsProvider
{
    /** The number without "+" or spaces, for providers that want plain digits. */
    protected function digits(string $phone): string
    {
        return preg_replace('/\D+/', '', $phone) ?? '';
    }

    protected function requireConfig(array $config, array $keys): void
    {
        foreach ($keys as $key) {
            if (blank($config[$key] ?? null)) {
                throw new ProviderRequestException($this->label().' '.str($key)->headline()->lower().' is required.');
            }
        }
    }
}
