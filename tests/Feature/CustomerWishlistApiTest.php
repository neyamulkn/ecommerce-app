<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Wishlist;
use App\Services\Packages\PackageStatusService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Laravel\Sanctum\Sanctum;
use Modules\Ecommerce\Models\EcommerceProduct;
use Tests\TestCase;

class CustomerWishlistApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Artisan::call('migrate', ['--path' => 'Modules/Ecommerce/Database/Migrations', '--realpath' => false]);

        // Ecommerce counts as installed and enabled.
        $this->mock(PackageStatusService::class, fn ($mock) => $mock->shouldReceive('isRuntimeAllowed')->andReturn(true));
    }

    public function test_guests_cannot_reach_the_wishlist(): void
    {
        $this->getJson('/api/v1/customer/wishlist')->assertUnauthorized();
    }

    public function test_a_customer_saves_lists_and_removes_items(): void
    {
        $lamp = $this->product('Ceramic Table Lamp');
        $tea = $this->product('Sylhet Tea Leaves');
        Sanctum::actingAs($this->customer());

        $this->postJson('/api/v1/customer/wishlist', ['type' => 'product', 'id' => $lamp->id])->assertCreated();
        $this->postJson('/api/v1/customer/wishlist', ['type' => 'product', 'id' => $tea->id])->assertCreated();
        // Saving twice keeps one row.
        $this->postJson('/api/v1/customer/wishlist', ['type' => 'product', 'id' => $tea->id])->assertCreated();

        $this->getJson('/api/v1/customer/wishlist?details=1')
            ->assertOk()
            ->assertJsonPath('data.keys', ["product:{$tea->id}", "product:{$lamp->id}"])
            ->assertJsonPath('data.items.0.title', 'Sylhet Tea Leaves')
            ->assertJsonPath('data.items.0.url', '/products/sylhet-tea-leaves')
            ->assertJsonPath('data.items.1.url', '/products/ceramic-table-lamp')
            ->assertJsonPath('data.items.1.price', 1200);

        $this->deleteJson("/api/v1/customer/wishlist/product/{$lamp->id}")
            ->assertOk()
            ->assertJsonPath('data.keys', ["product:{$tea->id}"]);
    }

    public function test_only_published_items_of_known_types_can_be_saved(): void
    {
        $draft = $this->product('Draft Product', ['status' => 'draft']);
        Sanctum::actingAs($this->customer());

        $this->postJson('/api/v1/customer/wishlist', ['type' => 'flight', 'id' => 1])->assertUnprocessable()->assertJsonValidationErrors('type');
        $this->postJson('/api/v1/customer/wishlist', ['type' => 'product', 'id' => $draft->id])->assertUnprocessable();
        $this->postJson('/api/v1/customer/wishlist', ['type' => 'product', 'id' => 999999])->assertUnprocessable();
        $this->assertSame(0, Wishlist::query()->count());
    }

    public function test_an_item_unpublished_later_drops_out_of_the_list(): void
    {
        $lamp = $this->product('Ceramic Table Lamp');
        Sanctum::actingAs($customer = $this->customer());
        $this->postJson('/api/v1/customer/wishlist', ['type' => 'product', 'id' => $lamp->id])->assertCreated();

        $lamp->update(['status' => 'draft']);

        $this->getJson('/api/v1/customer/wishlist?details=1')->assertOk()->assertJsonCount(0, 'data.items');
        $this->assertSame(1, Wishlist::query()->where('user_id', $customer->id)->count());
    }

    public function test_items_saved_as_a_guest_are_merged_after_sign_in(): void
    {
        $lamp = $this->product('Ceramic Table Lamp');
        $tea = $this->product('Sylhet Tea Leaves');
        $draft = $this->product('Draft Product', ['status' => 'draft']);
        Sanctum::actingAs($this->customer());
        $this->postJson('/api/v1/customer/wishlist', ['type' => 'product', 'id' => $lamp->id])->assertCreated();

        $this->postJson('/api/v1/customer/wishlist/sync', ['items' => [
            ['type' => 'product', 'id' => $lamp->id],
            ['type' => 'product', 'id' => $tea->id],
            ['type' => 'product', 'id' => $draft->id],
            ['type' => 'spaceship', 'id' => 7],
        ]])->assertOk();

        $this->assertEqualsCanonicalizing(["product:{$lamp->id}", "product:{$tea->id}"], $this->getJson('/api/v1/customer/wishlist')->json('data.keys'));
    }

    public function test_each_customer_sees_only_their_own_list(): void
    {
        $lamp = $this->product('Ceramic Table Lamp');
        Sanctum::actingAs($this->customer());
        $this->postJson('/api/v1/customer/wishlist', ['type' => 'product', 'id' => $lamp->id])->assertCreated();

        Sanctum::actingAs($this->customer());
        $this->getJson('/api/v1/customer/wishlist')->assertOk()->assertJsonPath('data.keys', []);
    }

    private function customer(): User
    {
        return User::factory()->create(['user_type' => 'customer']);
    }

    private function product(string $title, array $attributes = []): EcommerceProduct
    {
        return EcommerceProduct::query()->create([
            'title' => $title,
            'slug' => str($title)->slug()->toString(),
            'status' => 'published',
            'short_description' => $title,
            'regular_price' => 1200,
            ...$attributes,
        ]);
    }
}
