<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Review;
use App\Services\Packages\PackageStatusService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Tests\RequiresModules;
use Tests\TestCase;

#[RequiresModules('Ecommerce')]
class EcommerceStorefrontFiltersTest extends TestCase
{
    use RefreshDatabase;

    protected function afterRefreshingDatabase(): void
    {
        $this->artisan('migrate', [
            '--path' => 'Modules/Ecommerce/Database/Migrations',
            '--force' => true,
        ])->assertExitCode(0);

        $this->app->register(EcommerceServiceProvider::class);
        $this->mock(PackageStatusService::class)->shouldReceive('isRuntimeAllowed')
            ->andReturnUsing(fn (string $slug): bool => $slug === 'ecommerce');
        Route::middleware('api')->prefix('api/v1')->group(base_path('Modules/Ecommerce/Routes/api.php'));
    }

    public function test_shop_list_filters_by_categories_brands_price_discount_stock_and_rating(): void
    {
        $audio = $this->category('audio');
        $watches = $this->category('watches');
        $home = $this->category('home');

        $earbuds = $this->product('earbuds', 'Sonix', 50, 30, 10, $audio);    // 40% off, $30
        $watch = $this->product('watch', 'Pulse', 80, 72, 0, $watches);       // 10% off, $72, sold out
        $this->product('lamp', 'Lumi', 20, null, 5, $home);           // full price, $20
        $this->review($earbuds, 5);
        $this->review($watch, 3);

        $this->assertSlugs(['category' => 'audio,watches'], ['earbuds', 'watch']);
        $this->assertSlugs(['brand' => 'Lumi,Pulse'], ['lamp', 'watch']);
        $this->assertSlugs(['min_price' => 25, 'max_price' => 75], ['earbuds', 'watch']);
        $this->assertSlugs(['min_discount' => 25], ['earbuds']);
        $this->assertSlugs(['in_stock' => 1], ['earbuds', 'lamp']);
        $this->assertSlugs(['min_rating' => 4], ['earbuds']);

        $this->getJson('/api/v1/ecommerce/products?sort=price_low')
            ->assertOk()
            ->assertJsonPath('data.0.slug', 'lamp');

        $this->getJson('/api/v1/ecommerce/products?include_filters=1')
            ->assertOk()
            ->assertJsonPath('filters.price.min', 20)
            ->assertJsonPath('filters.price.max', 72)
            ->assertJsonPath('filters.brands', ['Lumi', 'Pulse', 'Sonix']);

    }

    private function assertSlugs(array $query, array $expected): void
    {
        $slugs = collect($this->getJson('/api/v1/ecommerce/products?'.http_build_query($query))->assertOk()->json('data'))
            ->pluck('slug')->sort()->values()->all();

        $this->assertSame($expected, $slugs, 'Filter: '.http_build_query($query));
    }

    private function category(string $slug): Category
    {
        return Category::query()->forceCreate(['name' => ucfirst($slug), 'slug' => $slug, 'module_key' => 'ecommerce', 'status' => true]);
    }

    private function product(string $slug, string $brand, float $regular, ?float $sale, int $stock, Category $category): EcommerceProduct
    {
        $product = EcommerceProduct::query()->create([
            'title' => ucfirst($slug),
            'slug' => $slug,
            'short_description' => $slug,
            'brand' => $brand,
            'regular_price' => $regular,
            'sale_price' => $sale,
            'sku' => strtoupper($slug),
            'stock' => $stock,
            'manage_stock' => true,
            'status' => 'published',
            'visibility' => 'public',
            'product_type' => 'physical',
        ]);
        $product->categories()->sync([$category->id => ['is_primary' => true]]);

        return $product;
    }

    private function review(EcommerceProduct $product, int $rating): void
    {
        Review::query()->forceCreate([
            'reviewable_type' => $product->getMorphClass(),
            'reviewable_id' => $product->id,
            'rating' => $rating,
            'status' => 'approved',
            'comment' => 'Demo review',
        ]);
    }
}
