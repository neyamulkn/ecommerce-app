<?php

namespace App\Support;

use App\Models\PaymentMethod;
use Closure;

final class PaymentMethodDetails
{
    public static function type(?string $method): string
    {
        $key = trim((string) $method);
        $configured = self::configuredMethod($key, false);

        return (string) data_get($configured?->configuration, 'type', 'other');
    }

    public static function allowedRule(string|array $usages): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail) use ($usages): void {
            if (! self::supports((string) $value, (array) $usages)) {
                $fail('Select an active payment method available for this transaction.');
            }
        };
    }

    public static function supports(string $method, array $usages): bool
    {
        $configured = self::configuredMethod($method, true);
        if (! $configured) {
            return false;
        }

        $availableUsages = match ($configured->direction) {
            'receive' => ['receive'],
            'pay' => ['pay', 'refund', 'payout_profile'],
            default => ['receive', 'pay', 'refund', 'payout_profile'],
        };

        return count(array_intersect($usages, $availableUsages)) > 0;
    }

    public static function reference(?string $method, mixed $reference, array $details = []): ?string
    {
        $value = trim((string) $reference);

        return $value !== '' ? $value : null;
    }

    /**
     * @return array<string, string>
     */
    public static function validationErrors(?string $method, mixed $reference, array $details = []): array
    {
        $type = self::type($method);
        $errors = [];

        if ($type !== 'cash' && blank($details['method_info'] ?? null)) {
            $errors['payment_details.method_info'] = 'Payment / provider information is required.';
        }

        if (in_array($type, ['bank', 'mobile_wallet', 'card', 'cheque'], true) && blank($reference)) {
            $errors['reference_no'] = 'Reference / Transaction No. is required for this payment method.';
        }

        return $errors;
    }

    private static function configuredMethod(string $key, bool $activeOnly): ?PaymentMethod
    {
        if ($key === '') {
            return null;
        }

        return PaymentMethod::query()
            ->where('key', $key)
            ->when($activeOnly, fn ($query) => $query->where('is_active', true))
            ->first();
    }

}
