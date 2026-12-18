<?php

namespace Tests\Unit;

use Modules\Marketing\Services\MarketingMessageContentService;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class MarketingMessageContentServiceTest extends TestCase
{
    #[Test]
    public function it_keeps_email_formatting_and_removes_unsafe_markup(): void
    {
        $messages = app(MarketingMessageContentService::class);
        $html = $messages->sanitizeEmailHtml(
            '<p class="ql-align-center" onclick="alert(1)">Hello <strong>{{customer_name}}</strong></p>'.
            '<script>alert(1)</script><a href="javascript:alert(1)">Book now</a>',
        );

        $this->assertStringContainsString('<strong>{{customer_name}}</strong>', $html);
        $this->assertStringContainsString('text-align:center', str_replace(' ', '', $html));
        $this->assertStringNotContainsStringIgnoringCase('onclick', $html);
        $this->assertStringNotContainsStringIgnoringCase('<script', $html);
        $this->assertStringNotContainsStringIgnoringCase('javascript:', $html);
    }

    #[Test]
    public function it_builds_safe_personalized_html_and_a_plain_text_fallback(): void
    {
        $messages = app(MarketingMessageContentService::class);
        $html = $messages->personalizeEmail(
            '<p>Hello <strong>{{customer_name}}</strong></p><p>Welcome back.</p>',
            '<Customer>',
        );

        $this->assertStringContainsString('&lt;Customer&gt;', $html);
        $this->assertSame("Hello <Customer>\nWelcome back.", $messages->toPlainText($html));
    }

    #[Test]
    public function it_keeps_hosted_images_email_safe_and_converts_relative_media_paths(): void
    {
        $messages = app(MarketingMessageContentService::class);
        $html = $messages->sanitizeEmailHtml(
            '<p>Latest offer</p><img src="/storage/media/offer.jpg" onclick="alert(1)">',
        );

        $this->assertStringContainsString(url('/storage/media/offer.jpg'), $html);
        $this->assertStringContainsString('max-width:100%', str_replace(' ', '', $html));
        $this->assertStringContainsString('alt=""', $html);
        $this->assertStringNotContainsStringIgnoringCase('onclick', $html);
    }
}
