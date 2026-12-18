<?php

namespace App\Services\Communication;

/**
 * Describes one provider form field. The admin form is drawn from these, and the
 * same list drives validation and decides which values are stored encrypted.
 */
final class ProviderField
{
    public static function text(string $key, string $label, bool $required = false, array $extra = []): array
    {
        return self::make('text', $key, $label, $required, $extra);
    }

    public static function secret(string $key, string $label, bool $required = true, array $extra = []): array
    {
        return self::make('password', $key, $label, $required, ['secret' => true, ...$extra]);
    }

    public static function email(string $key, string $label, bool $required = false, array $extra = []): array
    {
        return self::make('email', $key, $label, $required, $extra);
    }

    public static function number(string $key, string $label, bool $required = false, array $extra = []): array
    {
        return self::make('number', $key, $label, $required, $extra);
    }

    public static function textarea(string $key, string $label, bool $required = false, array $extra = []): array
    {
        return self::make('textarea', $key, $label, $required, $extra);
    }

    /** @param array<string, string> $options value => label */
    public static function select(string $key, string $label, array $options, mixed $default = null, array $extra = []): array
    {
        return self::make('select', $key, $label, false, [
            'options' => collect($options)->map(fn (string $text, string $value): array => ['value' => $value, 'label' => $text])->values()->all(),
            'default' => $default ?? array_key_first($options),
            ...$extra,
        ]);
    }

    /** Sender identity fields shared by every email provider. */
    public static function emailSender(): array
    {
        return [
            self::email('from_address', 'From address', true, ['help' => 'Use an address or domain verified with your provider.']),
            self::text('from_name', 'From name'),
            self::email('reply_to', 'Reply to'),
        ];
    }

    private static function make(string $type, string $key, string $label, bool $required, array $extra): array
    {
        return [
            'key' => $key,
            'label' => $label,
            'type' => $type,
            'required' => $required,
            'secret' => false,
            'placeholder' => null,
            'help' => null,
            'default' => null,
            // Shown under "More options" in the form.
            'advanced' => false,
            // Shown only while other fields hold these values, e.g. ['method' => 'POST'].
            'show_when' => null,
            ...$extra,
        ];
    }
}
