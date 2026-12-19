<?php

namespace Modules\Ecommerce\Database\Seeders;

use App\Models\Currency;
use App\Models\Notification;
use App\Models\PaymentMethod;
use App\Services\NotificationService;
use App\Services\PaymentMethodService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Seeder;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Services\DemoCourier;
use Modules\Ecommerce\Services\DemoPaymentGateway;
use Modules\Ecommerce\Services\EcommerceAdminOrderService;
use Modules\Ecommerce\Services\EcommerceCourierService;
use Modules\Ecommerce\Services\EcommerceOrderLifecycleService;

/**
 * Orders in every stage, for trying orders, parcels and courier cash by hand. Each run adds a fresh set, because
 * testing uses them up. The customers have no email address and nothing is sent while seeding.
 *
 * php artisan db:seed --class="Modules\Ecommerce\Database\Seeders\EcommerceOrderDemoSeeder"
 */
class EcommerceOrderDemoSeeder extends Seeder
{
    /** name, last digit of the phone (see DemoCourier), what happens, days ago, payment, products */
    private const ORDERS = [
        ['Rahim Uddin', 1, 'pending', 0, 'cash_on_delivery', 1],
        ['Sadia Islam', 2, 'pending', 0, 'cash_on_delivery', 2],
        ['Tanvir Ahmed', 3, 'confirmed', 0, 'cash_on_delivery', 1],
        ['Mitu Akter', 4, 'confirmed', 1, 'cash_on_delivery', 3],
        ['Hasan Mahmud', 5, 'confirmed', 1, 'record_payment', 2],
        ['Address Refused', 8, 'confirmed', 1, 'cash_on_delivery', 1],
        ['Will Not Accept', 9, 'confirmed', 1, 'cash_on_delivery', 1],
        ['Nadia Sultana', 1, 'booked', 2, 'cash_on_delivery', 1],
        ['Imran Hossain', 2, 'on_the_way', 2, 'cash_on_delivery', 2],
        ['Sumaiya Khan', 3, 'finished', 4, 'cash_on_delivery', 1],
        ['Fahim Rahman', 4, 'finished', 5, 'cash_on_delivery', 3],
        ['Rima Das', 5, 'finished', 6, 'record_payment', 2],
        ['Coming Back', 9, 'finished', 3, 'cash_on_delivery', 1],
        ['Order Cancelled', 6, 'cancelled', 3, 'pay_later', 1],
    ];

    public function run(): void
    {
        if (! app()->environment('local', 'testing')) {
            $this->command?->warn('Demo orders are only for a local site: they would show up in real sales reports.');

            return;
        }

        app(PaymentMethodService::class)->ensureGateway(DemoPaymentGateway::KEY, 'Demo payment', '');
        $this->silenceNotifications();
        $products = $this->products();
        if ($products->isEmpty()) {
            $this->call(EcommerceProductSeeder::class);
            $products = $this->products();
        }
        Currency::query()->firstOrCreate(['code' => 'BDT'], [
            'name' => 'Bangladeshi Taka', 'symbol' => '৳', 'decimal_places' => 0, 'exchange_rate' => 120, 'status' => Currency::STATUS_ACTIVE,
        ]);

        try {
            foreach (self::ORDERS as $index => [$name, $digit, $stage, $daysAgo, $payment, $count]) {
                Carbon::setTestNow(now()->subDays($daysAgo)->subMinutes($index));
                DB::transaction(fn () => $this->seedOrder(
                    $name, $digit, $stage, $payment, collect(range(0, $count - 1))->map(fn (int $step) => $products[($index + $step * 5) % $products->count()]),
                ));
                Carbon::setTestNow();
            }
        } finally {
            Carbon::setTestNow();
        }

        $this->command?->info(count(self::ORDERS).' demo orders added.');
    }

    /** @param  Collection<int, EcommerceProduct>  $products */
    private function seedOrder(string $name, int $digit, string $stage, string $payment, Collection $products): void
    {
        $paid = $payment === EcommerceOrder::PAYMENT_MODE_RECORD;
        $data = [
            'customer_mode' => 'walk_in',
            'walk_in_customer' => ['name' => $name, 'phone' => '0170000000'.$digit],
            'items' => $products->unique('id')->map(fn (EcommerceProduct $product): array => [
                'product_id' => $product->id, 'variant_id' => null, 'quantity' => 1,
            ])->values()->all(),
            'discount_type' => 'fixed', 'discount_value' => 0, 'shipping_total' => 2,
            'shipping_address' => ['address' => 'House 12, Road 5, Dhanmondi', 'city' => 'Dhaka', 'country' => 'Bangladesh'],
            'order_source' => 'phone',
            'payment_mode' => $payment,
            'internal_note' => 'Demo order',
        ];
        $request = Request::create('/');
        $orders = app(EcommerceAdminOrderService::class);
        if ($paid) {
            $data['payment_method'] = PaymentMethod::query()->where('is_active', true)->whereIn('direction', ['receive', 'both'])
                ->orderByRaw("`key` = 'bank_transfer' desc")->value('key');
            $data['received_amount'] = $orders->quote($request, $data)['grand_total'];
        }

        $order = $orders->create($request, $data, null);
        if ($stage === 'pending') {
            return;
        }

        $lifecycle = app(EcommerceOrderLifecycleService::class);
        if ($stage === 'cancelled') {
            $lifecycle->transition($order, 'cancelled', null, 'system', 'Demo: the customer changed their mind.');

            return;
        }

        $order = $lifecycle->transition($order, 'confirmed', null, 'system');
        $checks = ['booked' => 0, 'on_the_way' => 1, 'finished' => 2][$stage] ?? null;
        if ($checks === null) {
            return;
        }

        $couriers = app(EcommerceCourierService::class);
        $couriers->sendOrders(collect([$order]), DemoCourier::KEY, null);
        $shipment = $order->shipments()->first();
        for ($check = 0; $shipment && $check < $checks; $check++) {
            $shipment = $couriers->refresh($shipment);
        }
    }

    /** @return Collection<int, EcommerceProduct> */
    private function products(): Collection
    {
        return EcommerceProduct::query()
            ->where('status', 'published')
            ->where('product_type', 'physical')
            ->where('product_structure', '!=', 'bundle')
            ->where('stock', '>', 5)
            ->whereDoesntHave('variants')
            ->orderBy('regular_price')
            ->limit(20)
            ->get();
    }

    private function silenceNotifications(): void
    {
        config(['mail.default' => 'array']);
        app()->instance(NotificationService::class, new class extends NotificationService
        {
            public function __construct() {}

            public function send(
                string $type,
                ?string $title,
                ?string $message,
                array|int|string|null $recipientIds,
                ?Model $notifiable = null,
                array $data = [],
                ?int $createdBy = null,
                string $channel = 'database',
                int $priority = 1,
                ?string $panel = null,
                array|string|null $channels = null,
                ?string $idempotencyKey = null,
            ): Notification {
                return new Notification;
            }
        });
    }
}
