<?php

namespace Tests\Feature;

use App\Models\NotificationTemplate;
use App\Services\NotificationTemplateRegistryService;
use App\Services\NotificationTemplateService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class NotificationTemplateRegistryTest extends TestCase
{
    use RefreshDatabase;

    public function test_module_templates_are_registered_with_channel_variants(): void
    {
        app(NotificationTemplateRegistryService::class)->syncModule(
            'ecommerce',
            $this->definitions(),
        );

        $template = NotificationTemplate::query()
            ->where('key', 'ecommerce.order_update')
            ->with('emailVariant')
            ->firstOrFail();

        $this->assertSame('ecommerce', $template->module);
        $this->assertTrue($template->is_active);
        $this->assertSame('email', $template->emailVariant->channel);
        $this->assertStringContainsString('{{order_number}}', $template->emailVariant->body);
    }

    public function test_registry_updates_defaults_without_overwriting_admin_customization(): void
    {
        $registry = app(NotificationTemplateRegistryService::class);
        $definitions = $this->definitions();
        $registry->syncModule('ecommerce', $definitions);

        $template = NotificationTemplate::query()->where('key', 'ecommerce.order_update')->firstOrFail();
        $template->emailVariant()->update(['body' => '<p>My custom order email</p>']);
        $definitions[0]['variants']['email']['body'] = '<p>New module default {{order_number}}</p>';
        $registry->syncModule('ecommerce', $definitions);

        $variant = $template->emailVariant()->firstOrFail();
        $this->assertSame('<p>My custom order email</p>', $variant->body);
        $this->assertSame('<p>New module default {{order_number}}</p>', $variant->default_body);
    }

    public function test_disabling_module_hides_its_templates_and_variants(): void
    {
        $registry = app(NotificationTemplateRegistryService::class);
        $registry->syncModule('ecommerce', $this->definitions());
        $registry->setModuleActive('ecommerce', false);

        $template = NotificationTemplate::query()
            ->where('key', 'ecommerce.order_update')
            ->with('emailVariant')
            ->firstOrFail();

        $this->assertFalse($template->is_active);
        $this->assertFalse($template->emailVariant->is_active);
    }

    public function test_template_listing_uses_a_fixed_query_count(): void
    {
        app(NotificationTemplateRegistryService::class)->syncModule(
            'ecommerce',
            $this->definitions(),
        );

        $queries = 0;
        DB::listen(function () use (&$queries): void {
            $queries++;
        });

        $templates = app(NotificationTemplateService::class)->paginate(null, 20);
        $templates->items()[0]->emailVariant?->body;

        $this->assertLessThanOrEqual(3, $queries);
    }

    private function definitions(): array
    {
        return [[
            'key' => 'ecommerce.order_update',
            'name' => 'Order update',
            'description' => 'Order lifecycle updates.',
            'variables' => [
                'title',
                'customer_name',
                'message',
                'order_number',
                'action_url',
            ],
            'variants' => [
                'email' => [
                    'subject' => '{{title}} - {{order_number}}',
                    'body' => '<h1>{{title}}</h1><p>{{message}}</p><p>{{order_number}}</p>',
                ],
                'sms' => [
                    'body' => '{{title}}: {{order_number}}',
                ],
            ],
        ]];
    }
}
