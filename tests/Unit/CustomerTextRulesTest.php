<?php

namespace Tests\Unit;

use App\Rules\PersonName;
use App\Rules\PlainText;
use Illuminate\Support\Facades\Validator;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class CustomerTextRulesTest extends TestCase
{
    #[DataProvider('plainText')]
    public function test_plain_text_allows_normal_writing_and_rejects_markup(string $value, bool $valid, bool $multiline = false): void
    {
        $this->assertSame($valid, Validator::make(['v' => $value], ['v' => [new PlainText($multiline)]])->passes(), $value);
    }

    public static function plainText(): array
    {
        return [
            'sentence' => ['Need a visa for 2 adults & 1 child, budget < 50k?', true],
            'bangla' => ['আমি ভিসার জন্য আবেদন করতে চাই', true],
            'line breaks in a message' => ["Hello,\nI need help.", true, true],
            'line break in a single line' => ["Hello\nthere", false],
            'script tag' => ['<script>alert(1)</script>', false],
            'closing tag' => ['hello</div>', false],
            'image onerror' => ['<img src=x onerror=alert(1)>', false],
            'event handler' => ['x" onmouseover="alert(1)', false],
            'javascript link' => ['javascript:alert(1)', false],
            'encoded tag' => ['&lt;script&gt;', false],
            'null byte' => ["abc\0def", false],
        ];
    }

    #[DataProvider('names')]
    public function test_person_name_takes_names_in_any_script_only(string $value, bool $valid): void
    {
        $this->assertSame($valid, Validator::make(['v' => $value], ['v' => [new PersonName]])->passes(), $value);
    }

    public static function names(): array
    {
        return [
            'latin' => ['Anika Rahman', true],
            'apostrophe and hyphen' => ["Mary-Jane O'Neil", true],
            'initials' => ['Md. A. Karim', true],
            'bangla' => ['আনিকা রহমান', true],
            'digits' => ['Rahman1', false],
            'symbols' => ['Anika <b>', false],
            'starts with a dot' => ['.Anika', false],
        ];
    }
}
