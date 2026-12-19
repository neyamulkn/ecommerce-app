<?php

namespace Tests\Feature;

use Addons\SteadfastCourier\Providers\SteadfastCourierServiceProvider;
use Addons\SteadfastCourier\Services\SteadfastSettings;
use App\Models\Currency;
use App\Models\InstalledPackage;
use App\Models\PaymentMethod;
use App\Models\User;
use App\Services\Packages\PackageStatusService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Illuminate\Testing\TestResponse;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Data\CourierUpdate;
use Modules\Ecommerce\Database\Seeders\EcommerceOrderDemoSeeder;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceShipment;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommerceAdminOrderService;
use Modules\Ecommerce\Services\EcommerceCourierCashService;
use Modules\Ecommerce\Services\EcommerceCourierService;
use Modules\Ecommerce\Services\EcommerceShipmentService;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\RequiresModules;
use Tests\TestCase;

#[RequiresModules('Ecommerce')]
class EcommerceCourierTest extends TestCase
{
    use RefreshDatabase;

    protected function afterRefreshingDatabase(): void
    {
        if (! class_exists(SteadfastCourierServiceProvider::class)) {
            $this->markTestSkipped('The Steadfast add-on is not part of this install.');
        }
        $this->artisan('migrate', ['--path' => 'Modules/Ecommerce/Database/Migrations', '--force' => true])->assertExitCode(0);
        $this->app->register(EcommerceServiceProvider::class);
        $this->app->register(SteadfastCourierServiceProvider::class);
        $this->mock(PackageStatusService::class)->shouldIgnoreMissing()->shouldReceive('isRuntimeAllowed')->andReturn(true);
        Route::middleware('api')->prefix('api/v1')->group(base_path('Addons/SteadfastCourier/Routes/api.php'));
        Route::middleware('api')->prefix('api/v1/admin')->group(base_path('Addons/SteadfastCourier/Routes/admin_api.php'));
        Http::preventStrayRequests();

        InstalledPackage::query()->create(['package_type' => 'addon', 'slug' => SteadfastSettings::SLUG, 'name' => 'Steadfast', 'version' => '1.0.0', 'status' => 'enabled']);
        app(SteadfastSettings::class)->saveKeys('key-1234', 'secret-1234');
        Currency::query()->updateOrCreate(['code' => 'BDT'], ['name' => 'Taka', 'symbol' => '৳', 'exchange_rate' => 120, 'status' => 'active']);
        foreach (['cash' => 'cash', 'bank_transfer' => 'bank'] as $key => $type) {
            PaymentMethod::query()->updateOrCreate(['key' => $key], [
                'name' => ucfirst($type), 'direction' => 'receive', 'is_active' => true, 'is_checkout_enabled' => true,
                'configuration' => ['type' => $type],
            ]);
        }
    }

    public function test_a_parcel_is_booked_once_with_the_cash_to_collect_in_taka(): void
    {
        $this->steadfastBooks();
        [$order, $shipment] = $this->packed();

        $shipment = $this->send($order, $shipment);

        Http::assertSent(fn (HttpRequest $request): bool => $request->url() === 'https://portal.packzy.com/api/v1/create_order'
            && $request->hasHeader('Api-Key', 'key-1234')
            && $request['invoice'] === $shipment->shipment_number
            && $request['recipient_phone'] === '01700000000'
            && $request['recipient_address'] === 'Road 1, Dhaka'
            && (float) $request['cod_amount'] === 19200.0);
        $this->assertSame(
            ['Steadfast', 'TRACK1', 'https://steadfast.com.bd/tl/x', '99', CourierUpdate::BOOKED, '160.00', 'ready_to_ship'],
            [$shipment->courier_name, $shipment->tracking_number, $shipment->tracking_url, $shipment->courier_reference, $shipment->courier_state, $shipment->cod_amount, $shipment->status],
        );

        $this->assertRefused(fn () => $this->send($order, $shipment), 'already sent');
        Http::assertSentCount(1);
    }

    public function test_two_parcels_share_the_cash_without_losing_any(): void
    {
        $this->steadfastBooks();
        $order = $this->order(quantity: 3);
        $first = $this->send($order, $this->pack($order, 1));
        $second = $this->send($order, $this->pack($order, 2));

        $this->assertEquals([120, 240], [$first->cod_amount, $second->cod_amount]);
        $this->assertEquals($order->activeInvoice->due_amount, $first->cod_amount + $second->cod_amount);
    }

    public function test_a_prepaid_order_has_nothing_to_collect_and_staff_cannot_ask_for_more_than_is_due(): void
    {
        $this->steadfastBooks();
        [$prepaid, $shipment] = $this->packed(mode: 'pay_later');
        $this->assertEquals(0, $this->send($prepaid, $shipment)->cod_amount);

        [$order, $shipment] = $this->packed();
        $this->assertRefused(fn () => $this->send($order, $shipment, 161), 'more than the customer');
        $this->assertEquals(100, $this->send($order, $shipment, 100)->cod_amount);
    }

    public function test_a_refused_parcel_can_be_sent_again_and_an_unanswered_one_is_looked_up_first(): void
    {
        [$order, $shipment] = $this->packed();
        Http::fake(['*/create_order' => Http::sequence()
            ->push(['status' => 400, 'errors' => ['recipient_address' => ['Address is too short.']]])
            ->push('', 500),
            '*/status_by_invoice/*' => Http::response(['status' => 200, 'delivery_status' => 'in_review']),
        ]);

        $this->assertRefused(fn () => $this->send($order, $shipment), 'Address is too short.');
        $this->assertNull($shipment->refresh()->courier_provider);

        $this->assertRefused(fn () => $this->send($order, $shipment), 'problem right now');
        $this->assertSame(CourierUpdate::BOOKING, $shipment->refresh()->courier_state);

        // Steadfast did book it: no second parcel.
        $this->assertSame(CourierUpdate::BOOKED, $this->send($order, $shipment)->courier_state);
        $this->assertCount(2, Http::recorded(fn (HttpRequest $request): bool => str_ends_with($request->url(), '/create_order')));
    }

    /** @param  list<string>  $expected */
    #[DataProvider('statuses')]
    public function test_the_order_follows_the_courier(string $status, array $expected): void
    {
        $this->steadfastBooks(['*/status_by_cid/99' => Http::response(['status' => 200, 'delivery_status' => $status])]);
        [$order, $shipment] = $this->packed();
        $this->send($order, $shipment);

        $this->assertSame(1, $this->checkLater());
        $shipment->refresh();
        $this->assertSame($expected, [$shipment->courier_state, $shipment->status, $order->refresh()->order_status]);
    }

    public static function statuses(): array
    {
        return [
            ['in_review', ['booked', 'ready_to_ship', 'ready_to_ship']],
            ['pending', ['in_transit', 'shipped', 'shipped']],
            ['delivered_approval_pending', ['in_transit', 'shipped', 'shipped']],
            ['delivered', ['delivered', 'delivered', 'completed']],
            ['cancelled', ['returned', 'shipped', 'shipped']],
            ['something_new', ['on_hold', 'ready_to_ship', 'ready_to_ship']],
        ];
    }

    public function test_a_returned_parcel_frees_its_items_once_it_is_back(): void
    {
        $this->steadfastBooks(['*/status_by_cid/99' => Http::sequence()
            ->push(['delivery_status' => 'pending'])->push(['delivery_status' => 'cancelled'])]);
        [$order, $shipment] = $this->packed();
        $this->send($order, $shipment);
        $service = app(EcommerceShipmentService::class);

        $this->checkLater();
        $this->assertRefused(fn () => $service->updateStatus($order, $shipment->refresh(), 'cancelled', null), 'next valid');

        $this->checkLater();
        $service->updateStatus($order, $shipment->refresh(), 'cancelled', null);
        $this->assertSame('confirmed', $order->refresh()->order_status);
        $this->assertEquals(160, $this->send($order, $this->pack($order, 1))->cod_amount);
    }

    public function test_checking_stops_when_steadfast_refuses_the_keys(): void
    {
        $this->steadfastBooks(['*/status_by_cid/*' => Http::response([], 401)]);
        foreach (range(1, 4) as $ignored) {
            $this->send(...$this->packed());
        }

        $this->assertSame(0, $this->checkLater());
        $this->assertCount(2, Http::recorded(fn (HttpRequest $request): bool => str_contains($request->url(), 'status_by_cid')));
    }

    public function test_a_bulk_send_packs_the_orders_and_explains_what_was_left_out(): void
    {
        $this->steadfastBooks();
        $cancelled = $this->order();
        $cancelled->update(['order_status' => 'cancelled']);
        $badPhone = $this->order();
        $badPhone->update(['customer_phone' => '+1 555 0100']);

        $result = app(EcommerceCourierService::class)->sendOrders(collect([$this->order(), $cancelled, $badPhone]), 'steadfast', null);

        $this->assertSame(1, $result['sent']);
        $this->assertSame([$cancelled->order_number, $badPhone->order_number], array_column($result['failed'], 'order'));
        $this->assertStringContainsString('01XXXXXXXXX', $result['failed'][1]['reason']);
    }

    public function test_the_courier_payout_pays_the_orders_once(): void
    {
        $this->steadfastBooks(['*/status_by_cid/*' => Http::response(['delivery_status' => 'delivered'])]);
        [$order, $shipment] = $this->packed();
        $this->send($order, $shipment);
        $cash = app(EcommerceCourierCashService::class);
        $this->assertSame([], $cash->summary()['cash_totals']);

        $this->checkLater();
        $this->assertSame('160.00', $cash->summary()['cash_totals'][0]['amount']);
        $this->assertEquals(160, $order->activeInvoice()->value('due_amount'));

        $payout = ['method' => 'bank_transfer', 'reference_no' => 'SFC-1', 'parcels' => [['id' => $shipment->id, 'amount' => 160]]];
        $this->assertSame(1, $cash->received($payout, null));
        $this->assertEquals(0, $order->activeInvoice()->value('due_amount'));
        $this->assertSame([], $cash->summary()['cash_totals']);
        $this->assertRefused(fn () => $cash->received($payout, null), 'already recorded');
    }

    public function test_only_signed_webhooks_change_a_parcel(): void
    {
        $this->steadfastBooks();
        [$order, $shipment] = $this->packed();
        $this->send($order, $shipment);
        $event = ['notification_type' => 'delivery_status', 'consignment_id' => 99, 'invoice' => $shipment->shipment_number, 'status' => 'delivered'];

        $this->webhook($event, 'wrong')->assertUnauthorized();
        $this->assertSame('ready_to_ship', $shipment->refresh()->status);
        $this->webhook([...$event, 'consignment_id' => 5])->assertOk();
        $this->assertSame('ready_to_ship', $shipment->refresh()->status);

        $this->webhook($event)->assertOk();
        $this->assertSame('delivered', $shipment->refresh()->status);
        // A late event does not undo it.
        $this->webhook([...$event, 'status' => 'pending'])->assertOk();
        $this->assertSame(CourierUpdate::DELIVERED, $shipment->refresh()->courier_state);
    }

    public function test_keys_are_checked_before_they_are_saved_and_never_shown(): void
    {
        Http::fake(['*/get_balance' => Http::sequence()->push([], 401)->push(['status' => 200, 'current_balance' => 5])]);
        $this->withoutMiddleware();
        $this->actingAs(User::factory()->create());
        $keys = ['api_key' => 'new-key-9999', 'secret_key' => 'new-secret'];

        $this->putJson('/api/v1/admin/steadfast-courier/settings', $keys)->assertJsonValidationErrors('api_key');
        $this->assertSame('key-1234', app(SteadfastSettings::class)->apiKey());

        $response = $this->putJson('/api/v1/admin/steadfast-courier/settings', $keys)->assertOk()->assertJsonPath('data.api_key_hint', '••••9999');
        $this->assertStringNotContainsString('new-', $response->getContent());
        $this->assertStringNotContainsString('new-', (string) InstalledPackage::query()->where('slug', SteadfastSettings::SLUG)->value('settings->api_key'));
    }

    public function test_demo_orders_reach_every_stage_without_telling_anyone_and_the_demo_courier_is_local_only(): void
    {
        $this->assertNotContains('demo', array_column(app(EcommerceCourierService::class)->options(), 'key'));

        $this->app->detectEnvironment(fn (): string => 'local');
        $this->seed(EcommerceOrderDemoSeeder::class);

        $this->assertEquals(
            ['pending' => 2, 'confirmed' => 5, 'ready_to_ship' => 1, 'shipped' => 2, 'completed' => 3, 'cancelled' => 1],
            EcommerceOrder::query()->selectRaw('order_status, count(*) as total')->groupBy('order_status')->pluck('total', 'order_status')->all(),
        );
        $this->assertCount(2, app(EcommerceCourierCashService::class)->parcels('cash')->get());
        $this->assertSame(0, EcommerceOrder::query()->whereNotNull('customer_email')->count());
        $this->assertDatabaseCount('notifications', 0);
    }

    private function steadfastBooks(array $more = []): void
    {
        Http::fake([
            ...$more,
            '*/create_order' => Http::response(['status' => 200, 'consignment' => [
                'consignment_id' => 99, 'tracking_code' => 'TRACK1', 'tracking_link' => 'https://steadfast.com.bd/tl/x', 'status' => 'in_review',
            ]]),
        ]);
    }

    private function send(EcommerceOrder $order, EcommerceShipment $shipment, ?float $cash = null): EcommerceShipment
    {
        return app(EcommerceCourierService::class)->send($order, $shipment, 'steadfast', $cash, null);
    }

    private function checkLater(): int
    {
        $this->travel(1)->hours();

        return app(EcommerceCourierService::class)->refreshOpen();
    }

    /** @return array{EcommerceOrder, EcommerceShipment} */
    private function packed(string $mode = 'cash_on_delivery'): array
    {
        $order = $this->order($mode);

        return [$order, $this->pack($order, 1)];
    }

    private function pack(EcommerceOrder $order, int $quantity): EcommerceShipment
    {
        app(EcommerceShipmentService::class)->create($order, [
            'status' => 'ready_to_ship', 'items' => [['order_item_id' => $order->items()->value('id'), 'quantity' => $quantity]],
        ], null);

        return $order->shipments()->latest('id')->firstOrFail();
    }

    private function order(string $mode = 'cash_on_delivery', int $quantity = 1): EcommerceOrder
    {
        $product = EcommerceProduct::query()->create([
            'title' => 'Lamp', 'slug' => 'lamp-'.uniqid(), 'short_description' => 'Lamp', 'product_type' => 'physical',
            'shipping_type' => 'fixed', 'regular_price' => 100, 'stock' => 100, 'status' => 'published', 'visibility' => 'public',
        ]);
        $order = app(EcommerceAdminOrderService::class)->create(Request::create('/'), [
            'customer_mode' => 'walk_in', 'walk_in_customer' => ['name' => 'Buyer', 'phone' => '+880 1700-000000'],
            'items' => [['product_id' => $product->id, 'variant_id' => null, 'quantity' => $quantity]],
            'discount_type' => 'fixed', 'discount_value' => 0, 'shipping_total' => 60,
            'shipping_address' => ['address' => 'Road 1', 'city' => 'Dhaka'], 'order_source' => 'phone', 'payment_mode' => $mode,
        ], null);
        $order->update(['order_status' => 'confirmed']);

        return $order->refresh();
    }

    private function webhook(array $event, ?string $token = null): TestResponse
    {
        $body = json_encode($event);

        return $this->call('POST', '/api/v1/steadfast-courier/webhook', server: [
            'CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_SIGNATURE' => hash_hmac('sha256', $body, $token ?? app(SteadfastSettings::class)->webhookToken()),
        ], content: $body);
    }

    private function assertRefused(callable $action, string $message): void
    {
        try {
            $action();
        } catch (ValidationException $exception) {
            $this->assertStringContainsString($message, $exception->getMessage());

            return;
        }
        $this->fail("Expected a refusal containing: {$message}");
    }
}
