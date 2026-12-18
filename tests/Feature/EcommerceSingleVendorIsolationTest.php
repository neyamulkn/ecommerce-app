<?php

namespace Tests\Feature;

use App\Services\Packages\PackageStatusService;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Mockery\MockInterface;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Services\EcommerceProductService;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce')]
class EcommerceSingleVendorIsolationTest extends TestCase
{
    use RefreshDatabase;

    protected function afterRefreshingDatabase(): void
    {
        $this->artisan('migrate', [
            '--path' => 'Modules/Ecommerce/Database/Migrations',
            '--force' => true,
        ])->assertExitCode(0);
    }

    public function test_bulk_publish_does_not_query_seller_columns_when_multi_vendor_is_disabled(): void
    {
        $product = EcommerceProduct::query()->create([
            'title' => 'Admin product',
            'slug' => 'admin-product',
            'short_description' => 'Admin-owned product.',
            'product_type' => 'physical',
            'regular_price' => 100,
            'sku' => 'ADMIN-001',
            'stock' => 10,
            'status' => 'draft',
            'visibility' => 'public',
        ]);

        $this->mock(PackageStatusService::class, function (MockInterface $mock): void {
            $mock->shouldReceive('isRuntimeAllowed')
                ->with('multi-vendor')
                ->andReturnFalse();
        });

        $queries = [];
        DB::listen(function (QueryExecuted $query) use (&$queries): void {
            $queries[] = $query->sql;
        });

        $updated = app(EcommerceProductService::class)->updateStatus([$product->id], 'published');

        $this->assertSame(1, $updated);
        $this->assertSame('published', $product->refresh()->status);
        $this->assertFalse(collect($queries)->contains(
            fn (string $query): bool => str_contains(strtolower($query), 'seller_id'),
        ));
    }
}
