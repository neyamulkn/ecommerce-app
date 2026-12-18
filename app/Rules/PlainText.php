<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * Text a customer types (names, messages, notes) must stay plain text: no HTML tags, script links, inline event
 * handlers or hidden control characters. Screens escape output anyway; this stops the markup being stored at all.
 */
class PlainText implements ValidationRule
{
    private const MARKUP = [
        '/<\s*\/?\s*[a-z!?]/i',              // an HTML tag or comment: <script, </div, <!--, <?php
        '/(?:java|vb)script\s*:/i',          // javascript: / vbscript: links
        '/data\s*:\s*text\/html/i',          // data:text/html payloads
        '/\bon[a-z]{3,}\s*=/i',              // onclick=, onerror=, onload=...
        '/&#x?[0-9a-f]+;?|&lt;|&gt;/i',      // encoded tags that become markup once decoded
    ];

    public function __construct(private readonly bool $multiline = false) {}

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if ($value === null || $value === '') {
            return;
        }

        if (! is_string($value)) {
            $fail('The :attribute must be text.');

            return;
        }

        // Tabs and line breaks are fine in a message; every other control character is not.
        $controls = $this->multiline ? '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u' : '/[\x00-\x1F\x7F]/u';

        if (! mb_check_encoding($value, 'UTF-8') || preg_match($controls, $value)) {
            $fail('The :attribute contains characters that are not allowed.');

            return;
        }

        foreach (self::MARKUP as $pattern) {
            if (preg_match($pattern, $value)) {
                $fail('The :attribute must be plain text without HTML or code.');

                return;
            }
        }
    }
}
