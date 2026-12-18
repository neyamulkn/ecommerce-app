<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\User;
use App\Services\CustomerAudienceService;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Pagination\CursorPaginator;
use Illuminate\Support\Facades\DB;
use Modules\Ecommerce\Models\EcommerceCollection;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommerceCollectionService;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce')]
class EcommerceCollectionAudienceTest extends TestCase
{
    use RefreshDatabase;

    protected function afterRefreshingDatabase(): void
    {
        $this->artisan('migrate', [
            '--path' => 'Modules/Ecommerce/Database/Migrations',
            '--force' => true,
        ])->assertExitCode(0);

        $this->app->register(EcommerceServiceProvider::class);
    }

    public function test_product_candidates_use_cursor_pagination_without_overlapping_pages(): void
    {
        foreach (range(1, 25) as $index) {
            $this->product("Product {$index}", "product-{$index}", "SKU-{$index}");
        }

        $service = app(EcommerceCollectionService::class);
        $first = $service->productCandidates([]);
        $second = $service->productCandidates([
            'cursor' => $first->nextCursor()?->encode(),
        ]);

        $this->assertInstanceOf(CursorPaginator::class, $first);
        $this->assertCount(20, $first->items());
        $this->assertCount(5, $second->items());
        $this->assertEmpty(array_intersect(
            collect($first->items())->pluck('id')->all(),
            collect($second->items())->pluck('id')->all(),
        ));
    }

    public function test_dynamic_collection_uses_the_current_sale_or_regular_price(): void
    {
        $regular = $this->product('Regular match', 'regular-match', 'REGULAR-1', 100);
        $saleTooLow = $this->product('Sale too low', 'sale-too-low', 'SALE-LOW', 200, 80);
        $saleMatch = $this->product('Sale match', 'sale-match', 'SALE-MATCH', 50, 100);
        $collection = EcommerceCollection::query()->create([
            'name' => 'Current price range',
            'slug' => 'current-price-range',
            'mode' => 'dynamic',
            'status' => 'active',
            'rules' => [
                'minimum_price' => 90,
                'maximum_price' => 110,
            ],
        ]);

        $ids = app(EcommerceCollectionService::class)
            ->matchingProductsQuery($collection)
            ->orderBy('id')
            ->pluck('id')
            ->all();

        $this->assertSame([$regular->id, $saleMatch->id], $ids);
        $this->assertNotContains($saleTooLow->id, $ids);
    }

    public function test_audience_preview_uses_cursor_pages_and_skips_recounting_on_load_more(): void
    {
        foreach (range(1, 25) as $index) {
            $this->customer("CUS-{$index}", "customer{$index}@example.test");
        }

        $service = app(CustomerAudienceService::class);
        $first = $service->preview([], null, 10, true);
        $queries = [];
        DB::listen(function (QueryExecuted $query) use (&$queries): void {
            $queries[] = strtolower($query->sql);
        });

        $second = $service->preview(
            [],
            $first['pagination']['next_cursor'],
            10,
            false,
        );

        $this->assertSame(25, $first['estimated_count']);
        $this->assertCount(10, $first['recipients']);
        $this->assertNull($second['estimated_count']);
        $this->assertCount(10, $second['recipients']);
        $this->assertEmpty(array_intersect(
            collect($first['recipients'])->pluck('id')->all(),
            collect($second['recipients'])->pluck('id')->all(),
        ));
        $this->assertFalse(collect($queries)->contains(
            fn (string $sql): bool => str_contains($sql, 'count('),
        ));
    }

    public function test_saving_an_audience_stores_an_exact_filtered_estimate(): void
    {
        $user = User::factory()->create();
        $this->customer('CUS-ACTIVE-1', 'active1@example.test');
        $this->customer('CUS-ACTIVE-2', 'active2@example.test');
        $this->customer('CUS-INACTIVE', 'inactive@example.test', 'inactive');

        $audience = app(CustomerAudienceService::class)->save([
            'name' => 'Active customers',
            'is_active' => true,
            'filters' => ['status' => 'active'],
        ], null, $user->id);

        $this->assertSame(2, $audience->estimated_count);
        $this->assertSame(['status' => 'active'], $audience->filters);
        $this->assertSame($user->id, $audience->created_by);
        $this->assertSame($user->id, $audience->updated_by);
    }

    private function product(
        string $title,
        string $slug,
        string $sku,
        float $regularPrice = 100,
        ?float $salePrice = null,
    ): EcommerceProduct {
        return EcommerceProduct::query()->create([
            'title' => $title,
            'slug' => $slug,
            'short_description' => $title,
            'regular_price' => $regularPrice,
            'sale_price' => $salePrice,
            'sku' => $sku,
            'status' => 'published',
        ]);
    }

    private function customer(string $code, string $email, string $status = 'active'): Customer
    {
        return Customer::query()->create([
            'customer_code' => $code,
            'name' => $code,
            'email' => $email,
            'status' => $status,
        ]);
    }
}
