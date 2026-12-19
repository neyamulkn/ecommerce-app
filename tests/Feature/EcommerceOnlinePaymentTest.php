<?php

namespace Tests\Feature;

use Addons\Sslcommerz\Providers\SslcommerzServiceProvider;
use Addons\Sslcommerz\Services\SslcommerzSettings;
use App\Models\Currency;
use App\Models\Customer;
use App\Models\InstalledPackage;
use App\Models\OnlinePayment;
use App\Models\OnlinePaymentRefund;
use App\Models\PaymentMethod;
use App\Models\User;
use App\Services\Packages\PackageStatusService;
use App\Services\Payment\PaymentTransactionManager;
use App\Services\PaymentMethodService;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use Illuminate\Testing\TestResponse;
use Illuminate\Validation\ValidationException;
use Mockery\MockInterface;
use Modules\Ecommerce\Console\CheckOnlinePayments;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommerceOnlineRefundService;
use Modules\Ecommerce\Services\EcommerceOrderLifecycleService;
use Modules\Ecommerce\Services\EcommerceOrderNotifier;
use Modules\Ecommerce\Services\EcommerceSettingsService;
use Modules\Ecommerce\Services\EcommerceShipmentService;
use Modules\Ecommerce\Services\EcommerceUnpaidOrderService;
use Tests\RequiresModules;
use Tests\TestCase;

#[RequiresModules('Ecommerce')]
class EcommerceOnlinePaymentTest extends TestCase
{
    use RefreshDatabase;

    /** What the pretend SSLCommerz answers about a payment; null means it does not answer at all. */
    private ?array $transaction = [];

    private array $refund = ['APIConnect' => 'DONE', 'status' => 'success', 'refund_ref_id' => 'REF1'];

    private EcommerceProduct $product;

    private MockInterface $notifier;

    protected function afterRefreshingDatabase(): void
    {
        if (! class_exists(SslcommerzServiceProvider::class)) {
            $this->markTestSkipped('The SSLCommerz add-on is not part of this install.');
        }
        $this->artisan('migrate', ['--path' => 'Modules/Ecommerce/Database/Migrations', '--force' => true])->assertExitCode(0);
        $this->notifier = $this->mock(EcommerceOrderNotifier::class)->shouldIgnoreMissing();
        $this->app->register(EcommerceServiceProvider::class);
        $this->app->register(SslcommerzServiceProvider::class);
        $this->mock(PackageStatusService::class)->shouldIgnoreMissing()->shouldReceive('isRuntimeAllowed')->andReturn(true);
        Route::middleware('api')->prefix('api/v1')->group(base_path('Modules/Ecommerce/Routes/api.php'));
        Route::middleware('api')->prefix('api/v1/admin')->group(base_path('Addons/Sslcommerz/Routes/admin_api.php'));
        Route::getRoutes()->refreshNameLookups();

        InstalledPackage::query()->create(['package_type' => 'addon', 'slug' => SslcommerzSettings::SLUG, 'name' => 'SSLCommerz', 'version' => '1.0.0', 'status' => 'enabled']);
        app(SslcommerzSettings::class)->saveStore('teststore', 'secret-pass', true);
        app(PaymentMethodService::class)->ensureGateway('sslcommerz', 'SSLCommerz', '/sslcommerz');
        Currency::query()->updateOrCreate(['code' => 'BDT'], ['name' => 'Taka', 'symbol' => '৳', 'exchange_rate' => 120, 'status' => 'active']);
        PaymentMethod::query()->updateOrCreate(['key' => 'cash'], [
            'name' => 'Cash', 'direction' => 'receive', 'is_active' => true, 'is_checkout_enabled' => true, 'configuration' => ['type' => 'cash'],
        ]);
        $this->product = EcommerceProduct::query()->create([
            'title' => 'Lamp', 'slug' => 'lamp', 'short_description' => 'Lamp', 'product_type' => 'physical',
            'shipping_type' => 'free', 'regular_price' => 100, 'stock' => 10, 'status' => 'published', 'visibility' => 'public',
        ]);
        $this->fakeGateway();
    }

    public function test_an_order_is_paid_once_and_only_after_the_gateway_confirms_it(): void
    {
        $response = $this->placeOrder()->assertCreated()
            ->assertJsonPath('data.payment.redirect_url', 'https://sandbox.sslcommerz.com/pay/1');
        $order = EcommerceOrder::query()->firstOrFail();
        $payment = OnlinePayment::query()->firstOrFail();
        $this->assertSame(['pending', 'unpaid', 12000.0], [$order->order_status, $order->payment_status, (float) $payment->charged_amount]);
        $this->notifier->shouldNotHaveReceived('orderPlaced');
        Http::assertSent(fn (Request $request): bool => str_contains($request->url(), 'gwprocess')
            && $request['total_amount'] === '12000.00' && $request['tran_id'] === $payment->number
            && str_ends_with($request['success_url'], "/return/{$payment->number}/success"));

        // Anybody can open the success address; the gateway knows nothing about a payment yet.
        $page = $response->json('data.payment.path');
        $this->post($this->returnUrl($payment, 'success'), ['status' => 'VALID'])->assertRedirect($page.'?result=success');
        $this->assertSame('unpaid', $order->refresh()->payment_status);

        $this->transaction = $this->paid($payment);
        $this->post($this->returnUrl($payment, 'success'), ['val_id' => 'V1'])->assertRedirect($page);
        $this->post('/api/v1/ecommerce/payments/notify/sslcommerz', ['tran_id' => $payment->number, 'val_id' => 'V1'])->assertOk();

        $order->refresh();
        $this->assertSame('paid', $order->payment_status);
        $this->assertEquals([100, 0], [$order->activeInvoice->paid_amount, $order->activeInvoice->due_amount]);
        $this->assertSame(1, $order->activeInvoice->payments()->count());
        $this->assertSame('BANK1', $order->activeInvoice->payments()->first()->gateway_transaction_id);
        $this->notifier->shouldHaveReceived('orderPlaced')->once();

        $this->getJson($this->pageApi($page))->assertOk()
            ->assertJsonPath('data.amount_to_pay', '0.00')->assertJsonPath('data.last_payment.status', 'paid')
            ->assertJsonMissingPath('data.customer_name');
        $this->getJson($this->pageApi('/order-payment/'.$order->id.'-'.str_repeat('a', 40)))->assertNotFound();
    }

    public function test_a_refused_card_can_be_tried_again_with_the_same_order(): void
    {
        $page = $this->placeOrder()->json('data.payment.path');
        $first = OnlinePayment::query()->firstOrFail();
        $this->transaction = [...$this->paid($first), 'status' => 'FAILED', 'error' => 'Insufficient balance'];
        $this->post($this->returnUrl($first, 'failed'))->assertRedirect($page.'?result=failed');
        $this->getJson($this->pageApi($page))->assertJsonPath('data.amount_to_pay', '100.00')->assertJsonPath('data.gateways.0.key', 'sslcommerz');

        $this->postJson($this->pageApi($page), ['gateway' => 'sslcommerz'])->assertOk()
            ->assertJsonPath('data.redirect_url', 'https://sandbox.sslcommerz.com/pay/1');
        $this->assertSame(2, OnlinePayment::query()->count());

        // The first try went through after all: the second one must not open again.
        $this->transaction = $this->paid($first);
        $this->postJson($this->pageApi($page), ['gateway' => 'sslcommerz'])->assertJsonValidationErrors('payment');
        $this->assertSame('paid', EcommerceOrder::query()->first()->payment_status);
    }

    public function test_money_that_does_not_fit_the_order_waits_for_staff(): void
    {
        $this->placeOrder();
        $order = EcommerceOrder::query()->firstOrFail();
        $payment = OnlinePayment::query()->firstOrFail();
        $this->transaction = [...$this->paid($payment), 'currency_amount' => '10.00', 'amount' => '10.00'];
        $this->post($this->returnUrl($payment, 'success'));
        $this->assertSame([OnlinePayment::REVIEW, 'unpaid'], [$payment->refresh()->status, $order->refresh()->payment_status]);

        app(EcommerceOnlineRefundService::class)->refundReview($order, $payment, null);
        $this->assertSame(OnlinePayment::CLOSED, $payment->refresh()->status);
        $this->assertSame('REF1', $payment->refunds()->first()->gateway_reference);
        $this->assertSame(0, $order->activeInvoice->payments()->count());
    }

    public function test_a_payment_for_a_cancelled_order_is_kept_for_review(): void
    {
        $this->placeOrder();
        $order = EcommerceOrder::query()->firstOrFail();
        $payment = OnlinePayment::query()->firstOrFail();
        app(EcommerceOrderLifecycleService::class)->transition($order, 'cancelled');
        $this->transaction = $this->paid($payment);
        $this->post($this->returnUrl($payment, 'success'));

        $this->assertSame(OnlinePayment::REVIEW, $payment->refresh()->status);
        $this->notifier->shouldHaveReceived('onlinePaymentNeedsAttention')->once();
    }

    public function test_one_gateway_reference_never_pays_two_orders(): void
    {
        $this->placeOrder();
        $first = OnlinePayment::query()->firstOrFail();
        $this->transaction = $this->paid($first);
        $this->post($this->returnUrl($first, 'success'));
        $this->transaction = [];
        $this->placeOrder();
        $second = OnlinePayment::query()->latest('id')->firstOrFail();
        $this->transaction = $this->paid($second);
        $this->post($this->returnUrl($second, 'success'));

        $this->assertSame([OnlinePayment::PAID, OnlinePayment::REVIEW], [$first->refresh()->status, $second->refresh()->status]);
        $this->assertNull($second->gateway_reference);
    }

    public function test_a_validation_id_of_another_payment_is_not_believed(): void
    {
        $this->placeOrder();
        $payment = OnlinePayment::query()->firstOrFail();
        $this->transaction = [...$this->paid($payment), 'tran_id' => 'someone-else'];
        $this->post($this->returnUrl($payment, 'success'), ['val_id' => 'V1']);

        $this->assertSame(OnlinePayment::STARTED, $payment->refresh()->status);
    }

    public function test_a_silent_gateway_keeps_the_order_and_hides_the_password(): void
    {
        $this->transaction = null;
        $response = $this->placeOrder()->assertCreated()->assertJsonPath('data.payment.redirect_url', null);
        $this->assertSame(OnlinePayment::FAILED, OnlinePayment::query()->first()->status);
        $this->postJson($this->pageApi($response->json('data.payment.path')), ['gateway' => 'sslcommerz'])
            ->assertUnprocessable()->assertDontSee('secret-pass');
        $this->assertStringNotContainsString('secret-pass', json_encode(InstalledPackage::query()->where('slug', 'sslcommerz')->value('settings')));
    }

    public function test_orders_that_are_never_paid_give_the_stock_back(): void
    {
        $this->placeOrder();
        $order = EcommerceOrder::query()->firstOrFail();
        $this->assertEquals(9, $this->product->refresh()->stock);
        $service = app(EcommerceUnpaidOrderService::class);
        $this->assertSame(0, $service->release());

        $this->travel(4)->hours();
        $this->transaction = null;
        $this->assertSame(0, $service->release(), 'Without an answer the order may be paid.');
        $this->transaction = [];
        $this->assertSame(1, $service->release());
        $this->assertSame('cancelled', $order->refresh()->order_status);
        $this->assertEquals(10, $this->product->refresh()->stock);
    }

    public function test_an_order_waiting_for_its_payment_cannot_be_shipped(): void
    {
        $this->placeOrder();
        $order = EcommerceOrder::query()->firstOrFail();
        $parcel = ['items' => [['order_item_id' => $order->items()->value('id'), 'quantity' => 1]]];

        $this->expectExceptionMessage('Confirm the order before');
        app(EcommerceShipmentService::class)->create($order, $parcel, null);
    }

    public function test_a_payment_nobody_told_us_about_is_found(): void
    {
        $this->placeOrder();
        $this->transaction = $this->paid(OnlinePayment::query()->firstOrFail());
        $this->travel(4)->hours();
        $this->app->make(Kernel::class)->registerCommand($this->app->make(CheckOnlinePayments::class));
        $this->artisan('ecommerce:check-online-payments')->assertExitCode(0);

        $order = EcommerceOrder::query()->firstOrFail();
        $this->assertSame('paid', $order->payment_status);
        $this->assertNotSame('cancelled', $order->order_status);
    }

    public function test_only_the_advance_of_a_cash_order_is_paid_online(): void
    {
        $settings = app(EcommerceSettingsService::class);
        $all = $settings->all();
        $all['cod'] = [...$all['cod'], 'advance_type' => 'percent', 'advance_value' => 20];
        (fn () => $this->settings = $all)->call($settings);
        $this->app->instance(EcommerceSettingsService::class, $settings);

        $page = $this->placeOrder(['payment_method' => 'cash'])->assertCreated()->json('data.payment.path');
        $payment = OnlinePayment::query()->firstOrFail();
        $this->assertEquals([20, 2400], [$payment->amount, $payment->charged_amount]);
        $this->transaction = $this->paid($payment);
        $this->post($this->returnUrl($payment, 'success'));

        $order = EcommerceOrder::query()->firstOrFail();
        $this->assertEquals(['partial', 80], [$order->payment_status, $order->activeInvoice->due_amount]);
        $this->getJson($this->pageApi($page))->assertJsonPath('data.amount_to_pay', '0.00');
    }

    public function test_a_risky_payment_is_not_confirmed_by_itself(): void
    {
        $customer = Customer::query()->create(['customer_code' => 'C1', 'name' => 'Buyer', 'email' => 'b@example.test', 'status' => 'active']);
        $this->placeOrder();
        $order = EcommerceOrder::query()->firstOrFail();
        $order->update(['customer_id' => $customer->id]);
        $payment = OnlinePayment::query()->firstOrFail();
        $this->transaction = [...$this->paid($payment), 'risk_level' => '1'];
        $this->post($this->returnUrl($payment, 'success'));

        $this->assertSame(['paid', 'pending'], [$order->refresh()->payment_status, $order->order_status]);
        $this->assertTrue($order->metadata['online_payment']['risky']);
    }

    public function test_a_refund_goes_through_the_gateway_once(): void
    {
        $order = $this->paidOrder();
        $transaction = $order->activeInvoice->payments()->firstOrFail();
        $refunds = app(EcommerceOnlineRefundService::class);

        // No answer: the next try must use the same number, so SSLCommerz sees one refund.
        $this->refund = [];
        $this->assertThrows(fn () => $refunds->refund($order, $transaction, 40, 'Damaged', null), ValidationException::class);
        $number = OnlinePaymentRefund::query()->firstOrFail()->number;
        $this->assertThrows(fn () => $refunds->refund($order, $transaction, 30, 'Damaged', null), ValidationException::class);

        $this->refund = ['APIConnect' => 'DONE', 'status' => 'processing', 'refund_ref_id' => 'REF1'];
        $refunds->refund($order, $transaction, 40, 'Damaged', null);
        Http::assertSent(fn (Request $request): bool => $request->data()['refund_trans_id'] ?? $number === null);
        $refund = OnlinePaymentRefund::query()->sole();
        $this->assertSame([$number, OnlinePaymentRefund::PROCESSING, 'REF1'], [$refund->number, $refund->status, $refund->gateway_reference]);
        $this->assertEquals([40, 4800], [$refund->amount, $refund->charged_amount]);
        $this->assertEquals(40, $transaction->refunds()->sum('amount'));

        $this->assertThrows(fn () => $refunds->refund($order, $transaction->refresh(), 61, 'Too much', null), ValidationException::class);
        $refunds->refund($order, $transaction->refresh(), 60, 'The rest', null);
        $this->assertEquals(12000, OnlinePaymentRefund::query()->sum('charged_amount'));

        $this->refund = ['APIConnect' => 'DONE', 'status' => 'refunded'];
        $this->assertSame(2, $refunds->refreshOpen());
        $this->assertSame(2, OnlinePaymentRefund::query()->where('status', OnlinePaymentRefund::REFUNDED)->count());
    }

    public function test_a_refused_refund_changes_nothing(): void
    {
        $order = $this->paidOrder();
        $transaction = $order->activeInvoice->payments()->firstOrFail();
        $this->refund = ['APIConnect' => 'DONE', 'status' => 'failed', 'errorReason' => 'IP not allowed'];

        try {
            app(EcommerceOnlineRefundService::class)->refund($order, $transaction, 100, 'Damaged', null);
            $this->fail('The refund was accepted.');
        } catch (ValidationException $exception) {
            $this->assertStringContainsString('IP not allowed', $exception->getMessage());
        }
        $this->assertSame(0, $transaction->refunds()->count());
        $this->assertSame(OnlinePaymentRefund::REFUSED, OnlinePaymentRefund::query()->sole()->status);
        $this->assertThrows(fn () => app(PaymentTransactionManager::class)->void($transaction, 'Mistake', null), ValidationException::class);
    }

    public function test_a_gateway_without_keys_is_not_offered(): void
    {
        app(SslcommerzSettings::class)->clear();
        $this->placeOrder()->assertJsonValidationErrors('payment_method');
        $this->assertSame(0, EcommerceOrder::query()->count());
    }

    public function test_wrong_store_keys_are_not_saved_and_the_password_is_never_shown(): void
    {
        $this->actingAs(User::factory()->create());
        $store = ['store_id' => 'newstore', 'store_password' => 'new-pass', 'mode' => 'live'];
        $this->refund = ['APIConnect' => 'FAILED'];
        $this->putJson('/api/v1/admin/sslcommerz/settings', $store)->assertForbidden();
        $this->withoutMiddleware();
        $this->putJson('/api/v1/admin/sslcommerz/settings', $store)->assertJsonValidationErrors('store_id');
        $this->assertSame('teststore', app(SslcommerzSettings::class)->storeId());

        $this->refund = ['APIConnect' => 'DONE', 'element' => []];
        $this->putJson('/api/v1/admin/sslcommerz/settings', $store)->assertOk()
            ->assertJsonPath('data.mode', 'live')->assertDontSee('new-pass')->assertDontSee('newstore');
    }

    private function paidOrder(): EcommerceOrder
    {
        $this->placeOrder();
        $payment = OnlinePayment::query()->firstOrFail();
        $this->transaction = $this->paid($payment);
        $this->post($this->returnUrl($payment, 'success'));

        return EcommerceOrder::query()->firstOrFail();
    }

    private function placeOrder(array $data = []): TestResponse
    {
        $token = $this->postJson('/api/v1/ecommerce/checkout', [
            'source' => 'buy_now', 'product_id' => $this->product->id, 'quantity' => 1,
        ])->assertCreated()->json('data.checkout_token');

        return $this->postJson('/api/v1/ecommerce/checkout/place-order', [
            'expected_grand_total' => 100,
            'contact' => ['name' => 'Buyer', 'phone' => '01700000000'],
            'shipping_address' => ['address' => 'Road 1', 'city' => 'Dhaka'],
            'payment_method' => 'sslcommerz',
            ...$data,
        ], ['X-Checkout-Token' => $token]);
    }

    private function paid(OnlinePayment $payment): array
    {
        return [
            'status' => 'VALID', 'tran_id' => $payment->number, 'val_id' => 'V1', 'bank_tran_id' => 'BANK1',
            'amount' => $payment->charged_amount, 'currency_amount' => $payment->charged_amount, 'currency_type' => 'BDT',
            'card_type' => 'BKASH-BKash', 'risk_level' => '0',
        ];
    }

    private function returnUrl(OnlinePayment $payment, string $result): string
    {
        return "/api/v1/ecommerce/payments/return/{$payment->number}/{$result}";
    }

    private function pageApi(string $path): string
    {
        return '/api/v1/ecommerce/payments/order/'.basename($path);
    }

    private function fakeGateway(): void
    {
        Http::preventStrayRequests();
        Http::fake(function (Request $request) {
            if ($this->transaction === null) {
                throw new ConnectionException('Timeout for '.$request->url());
            }
            if (str_contains($request->url(), 'gwprocess')) {
                return Http::response(['status' => 'SUCCESS', 'sessionkey' => 'S1', 'GatewayPageURL' => 'https://sandbox.sslcommerz.com/pay/1']);
            }
            if (str_contains($request->url(), 'validationserverAPI')) {
                return Http::response(['APIConnect' => 'DONE', 'status' => 'INVALID_TRANSACTION', ...$this->transaction]);
            }
            $query = $request->data();
            if (isset($query['refund_trans_id']) || isset($query['refund_ref_id']) || ($query['tran_id'] ?? '') === 'connection-check') {
                return $this->refund === [] ? Http::response('busy', 500) : Http::response($this->refund);
            }

            return Http::response(['APIConnect' => 'DONE', 'element' => $this->transaction ? [$this->transaction] : []]);
        });
    }
}
