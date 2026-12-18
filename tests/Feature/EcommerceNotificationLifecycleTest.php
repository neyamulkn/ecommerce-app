<?php

namespace Tests\Feature;

use App\Models\CommunicationAccount;
use App\Models\Customer;
use App\Models\InstalledPackage;
use App\Models\Notification;
use App\Models\NotificationDelivery;
use App\Models\NotificationUser;
use App\Models\PaymentMethod;
use App\Models\Role;
use App\Models\User;
use App\Services\NotificationSettingsService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\View;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Providers\EcommerceServiceProvider;
use Modules\Ecommerce\Services\EcommerceOrderLifecycleService;
use Modules\Ecommerce\Services\EcommerceOrderNotifier;
use Modules\Ecommerce\Services\EcommerceSettingsService;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce')]
class EcommerceNotificationLifecycleTest extends TestCase
{
    use RefreshDatabase;

    protected function afterRefreshingDatabase(): void
    {
        $this->artisan('migrate', [
            '--path' => 'Modules/Ecommerce/Database/Migrations',
            '--force' => true,
        ])->assertExitCode(0);

        // The module database record is created after the test application boots,
        // so register its provider explicitly just as the runtime loader does.
        $this->app->register(EcommerceServiceProvider::class);
    }

    public function test_customer_receives_one_bell_notification_for_each_customer_facing_event(): void
    {
        [$user, $order] = $this->customerOrder();
        $notifier = app(EcommerceOrderNotifier::class);

        $notifier->orderPlaced($order);

        $order->update(['order_status' => 'confirmed']);
        $notifier->statusChanged($order->refresh());
        $notifier->paymentSubmitted($order->refresh());
        $notifier->paymentVerified($order->refresh());
        $notifier->fulfillmentChanged($order->refresh(), 'SHP-TEST-1', 'shipped');
        $notifier->returnChanged($order->refresh(), 'RET-TEST-1', 'approved');

        $this->assertSame(6, NotificationUser::query()->where('user_id', $user->id)->count());
        $this->assertEqualsCanonicalizing([
            'ecommerce_order_placed',
            'ecommerce_order_status_changed',
            'ecommerce_order_payment_submitted',
            'ecommerce_order_payment_verified',
            'ecommerce_fulfillment_changed',
            'ecommerce_return_status_changed',
        ], Notification::query()->pluck('type')->all());
    }

    public function test_repeating_the_same_event_does_not_create_a_duplicate_notification(): void
    {
        [$user, $order] = $this->customerOrder();
        $notifier = app(EcommerceOrderNotifier::class);

        $notifier->paymentVerified($order);
        $notifier->paymentVerified($order);

        $this->assertSame(1, Notification::query()
            ->where('type', 'ecommerce_order_payment_verified')
            ->count());
        $this->assertSame(1, NotificationUser::query()->where('user_id', $user->id)->count());
    }

    public function test_one_team_notification_is_shared_by_every_authorized_admin_recipient(): void
    {
        [, $order] = $this->customerOrder();
        $role = Role::query()->create([
            'name' => 'Super Admin',
            'slug' => 'super-admin',
            'role_for' => 'admin',
            'is_active' => true,
        ]);
        $admins = User::factory()->count(2)->create(['status' => 'active']);
        $role->users()->attach($admins->pluck('id'));

        app(EcommerceOrderNotifier::class)->orderPlaced($order);

        $notification = Notification::query()->where('type', 'ecommerce_new_order')->firstOrFail();
        $this->assertSame(2, $notification->recipients()->count());
        $this->assertEqualsCanonicalizing(
            $admins->pluck('id')->all(),
            $notification->recipients()->pluck('user_id')->all(),
        );
    }

    public function test_order_assignment_notifies_only_the_assigned_staff_member(): void
    {
        [, $order] = $this->customerOrder();
        $staff = User::factory()->create(['status' => 'active']);

        app(EcommerceOrderNotifier::class)->staffAssigned($order, $staff);

        $notification = Notification::query()->where('type', 'ecommerce_order_assigned')->firstOrFail();
        $this->assertSame([$staff->id], $notification->recipients()->pluck('user_id')->all());
    }

    public function test_ecommerce_settings_and_payment_methods_are_queried_once_per_request(): void
    {
        EcommerceSettingsService::forgetSharedCache();
        $first = app(EcommerceSettingsService::class);
        $second = app(EcommerceSettingsService::class);
        $this->assertSame($first, $second);

        DB::flushQueryLog();
        DB::enableQueryLog();

        $first->value('checkout.allow_guest_checkout');
        $second->value('checkout.checkout_session_minutes');
        $first->checkoutPaymentMethods();
        $second->checkoutPaymentMethods();

        $queries = collect(DB::getQueryLog())->pluck('query');
        $this->assertSame(1, $queries->filter(fn (string $query): bool => str_contains($query, 'installed_packages'))->count());
        $this->assertSame(1, $queries->filter(fn (string $query): bool => str_contains($query, 'payment_methods'))->count());
    }

    public function test_ecommerce_settings_cache_is_cleared_when_admin_settings_are_saved(): void
    {
        EcommerceSettingsService::forgetSharedCache();
        $module = InstalledPackage::query()->create([
            'slug' => 'ecommerce',
            'name' => 'Ecommerce',
            'status' => InstalledPackage::STATUS_ENABLED,
            'settings' => ['checkout' => ['allow_guest_checkout' => true]],
        ]);

        $this->assertTrue((bool) (new EcommerceSettingsService)->value('checkout.allow_guest_checkout'));

        $settings = $module->settings;
        data_set($settings, 'checkout.allow_guest_checkout', false);
        $module->update(['settings' => $settings]);

        $this->assertFalse((bool) (new EcommerceSettingsService)->value('checkout.allow_guest_checkout'));
    }

    public function test_central_notification_rules_control_ecommerce_delivery_channels(): void
    {
        $settings = app(NotificationSettingsService::class);

        $settings->update([
            'event_rules' => [
                'ecommerce' => [
                    'orders' => [
                        'new_order' => ['email' => false, 'sms' => true],
                    ],
                ],
            ],
        ]);

        $this->assertSame(
            ['database', 'sms'],
            $settings->channelsForEvent('ecommerce', 'orders', 'new_order'),
        );

        $settings->updateEventRule('ecommerce', 'orders', 'new_order', 'email', true);
        $settings->updateEventRule('ecommerce', 'orders', 'new_order', 'sms', false);

        $this->assertSame(
            ['database', 'email'],
            $settings->channelsForEvent('ecommerce', 'orders', 'new_order'),
        );
    }

    public function test_guest_order_notifications_use_checkout_email_and_phone(): void
    {
        Queue::fake();
        $this->configureCustomerChannels();
        $order = $this->guestOrder();

        app(EcommerceOrderNotifier::class)->orderPlaced($order);

        $deliveries = NotificationDelivery::query()
            ->whereHas('notification', fn ($query) => $query->where('type', 'ecommerce_order_placed'))
            ->orderBy('channel')
            ->get();

        $this->assertSame(['email', 'sms'], $deliveries->pluck('channel')->all());
        $this->assertTrue($deliveries->every(fn (NotificationDelivery $delivery): bool => $delivery->user_id === null));
        $this->assertSame('guest@example.com', data_get($deliveries->firstWhere('channel', 'email')?->payload, 'email_to'));
        $this->assertSame('+8801700000001', data_get($deliveries->firstWhere('channel', 'sms')?->payload, 'sms_to'));
    }

    public function test_registered_order_notifications_prefer_the_order_contact_snapshot(): void
    {
        Queue::fake();
        $this->configureCustomerChannels();
        [$user, $order] = $this->customerOrder();
        $order->update([
            'customer_email' => 'checkout@example.com',
            'customer_phone' => '+8801700000002',
        ]);

        app(EcommerceOrderNotifier::class)->orderPlaced($order->refresh());

        $deliveries = NotificationDelivery::query()
            ->whereHas('notification', fn ($query) => $query->where('type', 'ecommerce_order_placed'))
            ->get()
            ->keyBy('channel');

        $this->assertSame($user->id, $deliveries['email']->user_id);
        $this->assertSame('checkout@example.com', data_get($deliveries['email']->payload, 'email_to'));
        $this->assertSame('+8801700000002', data_get($deliveries['sms']->payload, 'sms_to'));
    }

    public function test_confirmed_status_creates_enabled_customer_email_and_sms_deliveries(): void
    {
        Queue::fake();
        $this->configureCustomerChannels();
        [, $order] = $this->customerOrder();

        app(EcommerceOrderLifecycleService::class)->transition($order, 'confirmed');

        $notification = Notification::query()
            ->where('type', 'ecommerce_order_status_changed')
            ->firstOrFail();

        $this->assertSame(
            ['email', 'sms'],
            $notification->deliveries()->orderBy('channel')->pluck('channel')->all(),
        );
    }

    public function test_order_email_delivery_is_created_from_project_mail_config_without_an_email_account(): void
    {
        Queue::fake();
        config([
            'mail.default' => 'smtp',
            'mail.from.address' => 'store@example.com',
            'mail.from.name' => 'Example Store',
            'mail.mailers.smtp' => [
                'transport' => 'smtp',
                'host' => 'smtp.example.com',
                'port' => 587,
                'encryption' => 'tls',
            ],
        ]);
        app(NotificationSettingsService::class)->updateEventRule(
            'ecommerce',
            'orders',
            'order_received',
            'email',
            true,
        );
        $order = $this->guestOrder();

        app(EcommerceOrderNotifier::class)->orderPlaced($order);

        $delivery = NotificationDelivery::query()
            ->whereHas('notification', fn ($query) => $query->where('type', 'ecommerce_order_placed'))
            ->where('channel', 'email')
            ->firstOrFail();

        $this->assertSame(NotificationDelivery::STATUS_PENDING, $delivery->status);
        $this->assertSame('guest@example.com', data_get($delivery->payload, 'email_to'));
    }

    public function test_order_placed_email_lists_items_totals_and_how_to_pay(): void
    {
        Queue::fake();
        $this->configureCustomerChannels();
        PaymentMethod::query()->updateOrCreate(['key' => 'cash'], [
            'name' => 'Cash on delivery',
            'is_active' => true,
            'configuration' => ['type' => 'cash', 'checkout_instructions' => 'Pay the courier when the parcel arrives.'],
        ]);
        $order = $this->guestOrder();
        $order->items()->create([
            'product_name' => 'Trail Running Shoes',
            'variant_snapshot' => [['attributeName' => 'Size', 'value' => ['name' => '42']]],
            'quantity' => 2,
            'regular_unit_price' => 60,
            'unit_price' => 50,
            'line_total' => 100,
        ]);

        app(EcommerceOrderNotifier::class)->orderPlaced($order);

        $payload = $this->deliveryPayload('ecommerce_order_placed', 'email');
        $html = View::make($payload['email_template'], $payload['email_template_data'])->render();

        $this->assertStringContainsString('Thanks for your order', $html);
        $this->assertStringContainsString('Trail Running Shoes', $html);
        $this->assertStringContainsString('Size: 42', $html);
        $this->assertStringContainsString('How to pay', $html);
        $this->assertStringContainsString('Pay the courier when the parcel arrives.', $html);
        $this->assertStringContainsString(format_currency(100, 'BDT'), $html);

        $sms = $this->deliveryPayload('ecommerce_order_placed', 'sms')['sms_message'];
        $this->assertStringContainsString('EC-GUEST-NOTIFY', $sms);
        $this->assertStringNotContainsString('<', $sms);
    }

    public function test_shipped_email_shows_courier_and_tracking_link(): void
    {
        Queue::fake();
        $this->configureCustomerChannels();
        $settings = app(NotificationSettingsService::class);
        $settings->updateEventRule('ecommerce', 'fulfillment', 'shipped', 'email', true);
        $settings->updateEventRule('ecommerce', 'fulfillment', 'shipped', 'sms', true);
        $order = $this->guestOrder();
        $order->shipments()->create([
            'shipment_number' => 'SHP-NOTIFY-1',
            'status' => 'shipped',
            'courier_name' => 'Pathao Courier',
            'tracking_number' => 'PTH-123',
            'tracking_url' => 'https://courier.example.com/track/PTH-123',
        ]);

        app(EcommerceOrderNotifier::class)->fulfillmentChanged($order, 'SHP-NOTIFY-1', 'shipped');

        $payload = $this->deliveryPayload('ecommerce_fulfillment_changed', 'email');
        $html = View::make($payload['email_template'], $payload['email_template_data'])->render();

        $this->assertStringContainsString('Your order is on the way', $html);
        $this->assertStringContainsString('Pathao Courier', $html);
        $this->assertStringContainsString('PTH-123', $html);
        $this->assertStringContainsString('https://courier.example.com/track/PTH-123', $html);
        $this->assertStringContainsString(
            'Track: https://courier.example.com/track/PTH-123',
            $this->deliveryPayload('ecommerce_fulfillment_changed', 'sms')['sms_message'],
        );
    }

    private function deliveryPayload(string $type, string $channel): array
    {
        return (array) NotificationDelivery::query()
            ->whereHas('notification', fn ($query) => $query->where('type', $type))
            ->where('channel', $channel)
            ->firstOrFail()
            ->payload;
    }

    private function customerOrder(): array
    {
        $user = User::factory()->create([
            'user_type' => 'customer',
            'status' => 'active',
        ]);
        $customer = Customer::query()->create([
            'customer_code' => 'CUS-TEST-1',
            'customer_type' => 'individual',
            'name' => 'Settings Test Customer',
            'email' => $user->email,
            'phone' => '01700000000',
            'status' => 'active',
            'portal_user_id' => $user->id,
            'portal_enabled' => true,
        ]);
        $order = EcommerceOrder::query()->create([
            'order_number' => 'EC-SETTINGS-TEST',
            'sales_channel' => EcommerceOrder::SALES_CHANNEL_STOREFRONT,
            'customer_id' => $customer->id,
            'customer_name' => $customer->name,
            'customer_email' => $customer->email,
            'customer_phone' => $customer->phone,
            'currency' => 'BDT',
            'subtotal' => 100,
            'discount_total' => 0,
            'shipping_total' => 0,
            'tax_total' => 0,
            'grand_total' => 100,
            'order_status' => 'pending',
            'payment_status' => 'unpaid',
            'payment_method' => 'cash',
            'placed_at' => now(),
        ]);

        return [$user, $order];
    }

    private function guestOrder(): EcommerceOrder
    {
        return EcommerceOrder::query()->create([
            'order_number' => 'EC-GUEST-NOTIFY',
            'sales_channel' => EcommerceOrder::SALES_CHANNEL_STOREFRONT,
            'customer_name' => 'Guest Customer',
            'customer_email' => 'guest@example.com',
            'customer_phone' => '+8801700000001',
            'currency' => 'BDT',
            'subtotal' => 100,
            'discount_total' => 0,
            'shipping_total' => 0,
            'tax_total' => 0,
            'grand_total' => 100,
            'order_status' => 'pending',
            'payment_status' => 'unpaid',
            'payment_method' => 'cash',
            'placed_at' => now(),
        ]);
    }

    private function configureCustomerChannels(): void
    {
        CommunicationAccount::query()->create([
            'label' => 'Test email',
            'channel' => 'email',
            'provider' => 'smtp',
            'is_active' => true,
            'health_status' => 'healthy',
            'is_default_transactional' => true,
        ]);
        CommunicationAccount::query()->create([
            'label' => 'Test SMS',
            'channel' => 'sms',
            'provider' => 'twilio',
            'is_active' => true,
            'health_status' => 'healthy',
            'is_default_transactional' => true,
        ]);

        $settings = app(NotificationSettingsService::class);
        foreach (['order_received', 'confirmed'] as $event) {
            $settings->updateEventRule('ecommerce', 'orders', $event, 'email', true);
            $settings->updateEventRule('ecommerce', 'orders', $event, 'sms', true);
        }
    }
}
