<?php

namespace App\Support;

final class CsvCell
{
    public static function safe(mixed $value): string
    {
        $text = str_replace("\0", '', (string) ($value ?? ''));
        if (is_int($value) || is_float($value)) {
            return $text;
        }

        return preg_match('/^[=+\-@]/', ltrim($text)) === 1 ? "'{$text}" : $text;
    }
}
