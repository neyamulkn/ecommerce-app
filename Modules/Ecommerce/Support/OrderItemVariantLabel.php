<?php

namespace Modules\Ecommerce\Support;

use Illuminate\Support\Str;

/**
 * Turns an order item's variant_snapshot into readable text, such as "Color: Blue, Size: 42".
 * Used wherever an order line is shown outside the app: invoices and customer emails.
 */
final class OrderItemVariantLabel
{
    public static function from(mixed $snapshot): ?string
    {
        if (! is_array($snapshot) || $snapshot === []) {
            return null;
        }

        $label = collect($snapshot)
            ->map(fn (mixed $option, mixed $key): ?string => self::option($option, $key))
            ->filter()
            ->implode(', ');

        return $label !== '' ? $label : null;
    }

    private static function option(mixed $option, mixed $key): ?string
    {
        if (! is_array($option)) {
            if (! is_scalar($option)) {
                return null;
            }

            return is_string($key)
                ? Str::headline($key).': '.(string) $option
                : (string) $option;
        }

        $label = $option['attributeName']
            ?? $option['attribute_name']
            ?? $option['attribute']
            ?? $option['attributeId']
            ?? (is_string($key) ? $key : null);
        $rawValue = $option['value'] ?? $option['name'] ?? $option['label'] ?? null;
        $value = is_array($rawValue)
            ? ($rawValue['name'] ?? $rawValue['label'] ?? $rawValue['value'] ?? $rawValue['id'] ?? null)
            : $rawValue;

        if (! is_scalar($value) || trim((string) $value) === '') {
            return null;
        }

        return $label
            ? Str::headline((string) $label).': '.trim((string) $value)
            : trim((string) $value);
    }
}
