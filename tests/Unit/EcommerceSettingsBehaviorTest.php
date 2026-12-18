<?php

namespace Tests\Unit;

use App\Services\NotificationService;
use App\Services\NotificationSettingsService;
use Illuminate\Support\Facades\Validator;
use Mockery;
use Modules\Ecommerce\Http\Requests\UpdateEcommerceSettingsRequest;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Services\EcommerceOrderApprovalService;
use Modules\Ecommerce\Services\EcommerceOrderNotifier;
use Modules\Ecommerce\Services\EcommerceSettingsService;
use ReflectionMethod;
use Tests\TestCase;
use Tests\RequiresModules;

#[RequiresModules('Ecommerce')]
class EcommerceSettingsBehaviorTest extends TestCase
{
    public function test_default_settings_pass_the_update_request_validation(): void
    {
        $settings = require base_path('Modules/Ecommerce/Config/settings.php');
        $validator = Validator::make(
            ['settings' => $settings],
            (new UpdateEcommerceSettingsRequest)->rules(),
        );

        $this->assertTrue($validator->passes(), $validator->errors()->toJson());
    }

    public function test_invalid_lifetime_and_return_window_values_are_rejected(): void
    {
        $settings = require base_path('Modules/Ecommerce/Config/settings.php');
        $settings['checkout']['guest_cart_expiry_days'] = 0;
        $settings['checkout']['checkout_session_minutes'] = 5;
        $settings['returns']['return_window_days'] = 366;

        $validator = Validator::make(
            ['settings' => $settings],
            (new UpdateEcommerceSettingsRequest)->rules(),
        );

        $this->assertTrue($validator->fails());
        $this->assertArrayHasKey('settings.checkout.guest_cart_expiry_days', $validator->errors()->toArray());
        $this->assertArrayHasKey('settings.checkout.checkout_session_minutes', $validator->errors()->toArray());
        $this->assertArrayHasKey('settings.returns.return_window_days', $validator->errors()->toArray());
    }

    public function test_notification_channel_toggles_control_external_delivery_only(): void
    {
        $settings = Mockery::mock(NotificationSettingsService::class);
        $settings->shouldReceive('channelsForEvent')
            ->with('ecommerce', 'orders', 'new_order')
            ->andReturn(['database']);
        $settings->shouldReceive('channelsForEvent')
            ->with('ecommerce', 'fulfillment', 'shipped')
            ->andReturn(['database', 'email', 'sms']);

        $notifier = new EcommerceOrderNotifier(
            Mockery::mock(NotificationService::class),
            $settings,
        );
        $channels = new ReflectionMethod($notifier, 'channels');

        $this->assertSame(['database'], $channels->invoke($notifier, 'orders', 'new_order'));
        $this->assertSame(
            ['database', 'email', 'sms'],
            $channels->invoke($notifier, 'fulfillment', 'shipped'),
        );
    }

    public function test_paid_order_auto_confirmation_respects_master_and_guest_review_toggles(): void
    {
        $order = new EcommerceOrder([
            'order_status' => 'pending',
            'grand_total' => 500,
        ]);
        $order->setRelation('customer', null);

        $this->assertFalse($this->approvalService([
            'order_approval.automation_enabled' => false,
        ])->shouldConfirmPaidOrder($order));

        $this->assertFalse($this->approvalService([
            'order_approval.automation_enabled' => true,
            'payment_handling.auto_confirm_fully_paid_orders' => true,
            'order_approval.always_review_guest_orders' => true,
        ])->shouldConfirmPaidOrder($order));

        $this->assertTrue($this->approvalService([
            'order_approval.automation_enabled' => true,
            'payment_handling.auto_confirm_fully_paid_orders' => true,
            'order_approval.always_review_guest_orders' => false,
            'order_approval.review_orders_above' => null,
        ])->shouldConfirmPaidOrder($order));

        $this->assertFalse($this->approvalService([
            'order_approval.automation_enabled' => true,
            'payment_handling.auto_confirm_fully_paid_orders' => true,
            'order_approval.always_review_guest_orders' => false,
            'order_approval.review_orders_above' => 100,
        ])->shouldConfirmPaidOrder($order));
    }

    private function approvalService(array $values): EcommerceOrderApprovalService
    {
        $settings = Mockery::mock(EcommerceSettingsService::class);
        $settings->shouldReceive('value')->andReturnUsing(
            fn (string $key, mixed $default = null): mixed => $values[$key] ?? $default,
        );

        return new EcommerceOrderApprovalService($settings);
    }
}
