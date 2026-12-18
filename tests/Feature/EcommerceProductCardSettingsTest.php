<?php

namespace Tests\Feature;

use App\Models\InstalledPackage;
use App\Services\FrontendSettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Validator;
use Modules\Ecommerce\Http\Requests\UpdateEcommerceSettingsRequest;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommerceSettingsService;
use Tests\RequiresModules;
use Tests\TestCase;

#[RequiresModules('Ecommerce')]
class EcommerceProductCardSettingsTest extends TestCase
{
    use RefreshDatabase;

    protected function afterRefreshingDatabase(): void
    {
        $this->app->register(EcommerceServiceProvider::class);
    }

    public function test_saved_product_card_settings_reach_the_storefront_site_settings(): void
    {
        $payload = app(FrontendSettingsService::class)->all();
        $this->assertSame('standard', data_get($payload, 'ecommerce.product_card.preset'));
        $this->assertTrue(data_get($payload, 'ecommerce.product_card.show_add_to_cart'));

        InstalledPackage::query()->create([
            'package_type' => 'module',
            'slug' => 'ecommerce',
            'name' => 'Ecommerce',
            'status' => 'enabled',
            'settings' => ['product_card' => ['preset' => 'minimal', 'show_add_to_cart' => false]],
        ]);
        // A new request gets a fresh settings service.
        $this->app->forgetInstance(EcommerceSettingsService::class);

        $this->assertSame('minimal', app(EcommerceSettingsService::class)->value('product_card')['preset']);

        $payload = app(FrontendSettingsService::class)->all();
        $this->assertSame('minimal', data_get($payload, 'ecommerce.product_card.preset'));
        $this->assertFalse(data_get($payload, 'ecommerce.product_card.show_add_to_cart'));
    }

    public function test_product_card_values_are_validated(): void
    {
        $rules = collect((new UpdateEcommerceSettingsRequest)->rules())
            ->filter(fn ($rule, string $key): bool => str_starts_with($key, 'settings.product_card'))
            ->all();

        $valid = ['settings' => ['product_card' => [
            'preset' => 'deal', 'image_ratio' => 'portrait', 'button_style' => 'icon', 'title_lines' => 1,
            'low_stock' => 'always', 'button_text' => 'Buy now',
        ]]];
        $this->assertTrue(Validator::make($valid, $rules)->passes());

        $invalid = ['settings' => ['product_card' => ['image_ratio' => 'circle', 'title_lines' => 3, 'button_text' => str_repeat('x', 31)]]];
        $errors = Validator::make($invalid, $rules)->errors();
        $this->assertTrue($errors->has('settings.product_card.image_ratio'));
        $this->assertTrue($errors->has('settings.product_card.title_lines'));
        $this->assertTrue($errors->has('settings.product_card.button_text'));
    }
}
