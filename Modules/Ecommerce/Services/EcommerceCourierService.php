<?php

namespace Modules\Ecommerce\Services;

use App\Models\Currency;
use App\Services\CurrencyService;
use Illuminate\Contracts\Foundation\Application;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Contracts\CourierProvider;
use Modules\Ecommerce\Data\CourierParcel;
use Modules\Ecommerce\Data\CourierUpdate;
use Modules\Ecommerce\Exceptions\CourierAccountRefused;
use Modules\Ecommerce\Exceptions\CourierException;
use Modules\Ecommerce\Models\EcommerceOrder;
use Modules\Ecommerce\Models\EcommerceOrderItem;
use Modules\Ecommerce\Models\EcommerceShipment;

/** Sends shipments to a courier add-on and keeps their status the same as the courier's. */
class EcommerceCourierService
{
    private const SENDABLE_ORDERS = ['confirmed', 'processing', 'ready_to_ship', 'partially_shipped'];

    private const SENDABLE_SHIPMENTS = ['processing', 'ready_to_ship'];

    public function __construct(
        private readonly Application $app,
        private readonly EcommerceShipmentService $shipments,
    ) {}

    /** @return Collection<string, CourierProvider> */
    public function ready(): Collection
    {
        return collect($this->app->tagged(CourierProvider::TAG))
            ->filter(fn (CourierProvider $courier): bool => $courier->ready())
            ->keyBy(fn (CourierProvider $courier): string => $courier->key());
    }

    /** @return list<array{key: string, name: string}> */
    public function options(): array
    {
        return $this->ready()
            ->map(fn (CourierProvider $courier): array => ['key' => $courier->key(), 'name' => $courier->name()])
            ->values()->all();
    }

    /** Whether the shop can still send this shipment. */
    public function canSend(EcommerceShipment $shipment): bool
    {
        return in_array($shipment->status, self::SENDABLE_SHIPMENTS, true)
            && ($shipment->courier_provider === null || $this->isUnanswered($shipment));
    }

    /**
     * What the courier should collect for this shipment: the unpaid part of a cash on delivery order, shared over its
     * parcels by the value of their items. The last parcel gets whatever is left, so the parts always add up.
     */
    public function cashToCollect(EcommerceOrder $order, EcommerceShipment $shipment): float
    {
        if (! $this->isCod($order)) {
            return 0.0;
        }

        $open = $this->uncollected($order, $shipment);
        $items = $order->items->keyBy('id');
        $value = fn (Collection $lines): float => (float) $lines->sum(
            fn ($line): float => (int) $line->quantity * $this->unitValue($items->get($line->order_item_id)),
        );
        $sent = $this->otherParcels($order, $shipment)->flatMap->items;
        $orderValue = (float) $order->items->sum(
            fn (EcommerceOrderItem $item): float => ((int) $item->quantity - (int) $item->cancelled_quantity) * $this->unitValue($item),
        );
        $unsent = $orderValue - $value($sent);
        $own = $value($shipment->items);

        return $unsent <= 0 || $own >= $unsent - 0.005 ? $open : round($open * $own / $unsent, 2);
    }

    public function send(EcommerceOrder $order, EcommerceShipment $shipment, string $courierKey, ?float $cash, ?int $userId): EcommerceShipment
    {
        $courier = $this->ready()->get($courierKey)
            ?? throw ValidationException::withMessages(['courier' => 'This courier is not set up.']);

        [$order, $shipment, $unanswered] = DB::transaction(function () use ($order, $shipment, $courier, $cash): array {
            $order = EcommerceOrder::query()->lockForUpdate()->with(['items', 'activeInvoice', 'shipments.items'])->findOrFail($order->id);
            $shipment = EcommerceShipment::query()->lockForUpdate()->with('items.orderItem')->findOrFail($shipment->id);
            abort_unless((int) $shipment->order_id === (int) $order->id, 404);
            $this->ensureCanSend($order, $shipment);

            $cash ??= $this->cashToCollect($order, $shipment);
            if ($cash > $this->uncollected($order, $shipment) + 0.001) {
                throw ValidationException::withMessages(['cod_amount' => 'The cash to collect is more than the customer still has to pay.']);
            }

            $unanswered = $this->isUnanswered($shipment);
            $shipment->update([
                'courier_provider' => $courier->key(),
                'courier_state' => CourierUpdate::BOOKING,
                'courier_error' => null,
                'cod_amount' => $cash,
            ]);

            return [$order, $shipment, $unanswered];
        });

        try {
            $update = $this->book($courier, $order, $shipment, $unanswered);
        } catch (CourierException $exception) {
            $shipment->update([
                'courier_error' => str($exception->getMessage())->limit(250)->toString(),
                // Refused: the shipment is free again. Not answered: keep it, so it is not sent twice.
                ...($exception->uncertain ? [] : ['courier_provider' => null, 'courier_state' => null, 'cod_amount' => null]),
            ]);

            throw ($exception->account ? CourierAccountRefused::class : ValidationException::class)::withMessages([
                'courier' => $exception->getMessage(),
            ]);
        }

        if ($shipment->status === 'processing') {
            $this->shipments->updateStatus($order, $shipment, 'ready_to_ship', $userId);
        }

        return $this->apply($shipment->refresh(), $update, $userId);
    }

    /**
     * Packs everything that is left in these orders and sends it.
     *
     * @param  Collection<int, EcommerceOrder>  $orders
     * @return array{sent: int, failed: list<array{order: string, reason: string}>}
     */
    public function sendOrders(Collection $orders, string $courierKey, ?int $userId): array
    {
        $result = ['sent' => 0, 'failed' => []];
        $stopped = null;

        foreach ($orders as $order) {
            try {
                if ($stopped) {
                    throw ValidationException::withMessages(['courier' => $stopped]);
                }
                $parcels = $this->parcelsToSend($order, $userId);
                if ($parcels->isEmpty()) {
                    throw ValidationException::withMessages(['order' => 'Nothing left to send.']);
                }
                foreach ($parcels as $shipment) {
                    $this->send($order, $shipment, $courierKey, null, $userId);
                    $result['sent']++;
                }
            } catch (CourierAccountRefused $exception) {
                $stopped = $exception->getMessage();
                $result['failed'][] = ['order' => $order->order_number, 'reason' => $stopped];
            } catch (ValidationException $exception) {
                $result['failed'][] = [
                    'order' => $order->order_number,
                    'reason' => (string) collect($exception->errors())->flatten()->first(),
                ];
            }
        }

        return $result;
    }

    /** Asks the courier for the latest status. */
    public function refresh(EcommerceShipment $shipment, ?int $userId = null): EcommerceShipment
    {
        $courier = $this->ready()->get((string) $shipment->courier_provider)
            ?? throw ValidationException::withMessages(['courier' => 'This courier is not set up.']);

        try {
            return $this->check($courier, $shipment, $userId);
        } catch (CourierException $exception) {
            throw ValidationException::withMessages(['courier' => $exception->getMessage()]);
        }
    }

    /** Saves a status the courier sent by itself (webhook). */
    public function receive(EcommerceShipment $shipment, CourierUpdate $update): EcommerceShipment
    {
        // Events can arrive late or twice: a finished parcel stays finished.
        return in_array($shipment->courier_state, CourierUpdate::OPEN, true) || $shipment->courier_state === CourierUpdate::BOOKING
            ? $this->apply($shipment, $update, null)
            : $shipment;
    }

    /** Checks parcels that are still on their way, the longest unchecked first. */
    public function refreshOpen(int $limit = 200): int
    {
        $couriers = $this->ready();
        $checked = 0;
        $refused = [];
        $shipments = EcommerceShipment::query()
            ->whereIn('courier_provider', $couriers->keys())
            ->whereIn('courier_state', CourierUpdate::OPEN)
            ->where('status', '!=', 'cancelled')
            ->where('courier_booked_at', '>', now()->subDays(60))
            ->where(fn ($query) => $query->whereNull('courier_checked_at')->orWhere('courier_checked_at', '<', now()->subMinutes(25)))
            ->orderBy('courier_checked_at')
            ->limit($limit)
            ->get();

        foreach ($shipments as $shipment) {
            // Couriers lock an account after repeated refusals, so stop at the second one.
            if (($refused[$shipment->courier_provider] ?? 0) >= 2) {
                continue;
            }
            try {
                $this->check($couriers[$shipment->courier_provider], $shipment, null);
                $checked++;
            } catch (CourierException $exception) {
                if ($exception->account) {
                    $refused[$shipment->courier_provider] = ($refused[$shipment->courier_provider] ?? 0) + 1;
                }
            } catch (ValidationException $exception) {
                report($exception);
            }
        }

        return $checked;
    }

    /** @throws CourierException after saving it on the shipment, where staff can see it. */
    private function check(CourierProvider $courier, EcommerceShipment $shipment, ?int $userId): EcommerceShipment
    {
        try {
            $update = $courier->status($shipment);
        } catch (CourierException $exception) {
            $shipment->update([
                'courier_checked_at' => now(),
                'courier_error' => str($exception->getMessage())->limit(250)->toString(),
            ]);

            throw $exception;
        }

        return $this->apply($shipment, $update, $userId);
    }

    private function book(CourierProvider $courier, EcommerceOrder $order, EcommerceShipment $shipment, bool $unanswered): CourierUpdate
    {
        if ($unanswered) {
            try {
                return $courier->status($shipment);
            } catch (CourierException $exception) {
                if ($exception->uncertain) {
                    throw $exception;
                }
                // The courier does not know it, so it can be sent again.
            }
        }

        $address = $order->shipping_address ?? [];
        $items = $shipment->items;

        return $courier->book(new CourierParcel(
            number: $shipment->shipment_number,
            name: (string) $order->customer_name,
            phone: (string) $order->customer_phone,
            address: collect(['address', 'city', 'area', 'state', 'postal_code'])
                ->map(fn (string $key): string => trim((string) ($address[$key] ?? '')))
                ->filter()->unique()->implode(', '),
            codAmount: $this->toCurrency((float) $shipment->cod_amount, (string) $order->currency, $courier->currency(), $courier->name()),
            quantity: (int) $items->sum('quantity'),
            description: $items->map(fn ($line): string => "{$line->orderItem?->product_name} x {$line->quantity}")->implode(', '),
            note: $order->customer_note,
        ));
    }

    private function apply(EcommerceShipment $shipment, CourierUpdate $update, ?int $userId): EcommerceShipment
    {
        $shipment->update([
            'courier_state' => $update->state,
            'courier_status' => $update->label,
            'courier_error' => null,
            'courier_checked_at' => now(),
            'courier_booked_at' => $shipment->courier_booked_at ?? now(),
            'courier_name' => $this->ready()->get((string) $shipment->courier_provider)?->name() ?? $shipment->courier_name,
            ...array_filter([
                'courier_reference' => $update->reference,
                'tracking_number' => $update->trackingNumber,
                'tracking_url' => $update->trackingUrl,
            ]),
        ]);

        $steps = match ($update->state) {
            // A refused or half accepted parcel did leave the shop; staff decide what happens next.
            CourierUpdate::IN_TRANSIT, CourierUpdate::PARTIAL, CourierUpdate::RETURNED => ['ready_to_ship', 'shipped'],
            CourierUpdate::DELIVERED => ['ready_to_ship', 'shipped', 'delivered'],
            default => [],
        };
        $current = array_search($shipment->status, $steps, true);
        if ($steps !== [] && ! in_array($shipment->status, ['cancelled', 'delivered'], true)) {
            foreach (array_slice($steps, $current === false ? 0 : $current + 1) as $status) {
                $this->shipments->updateStatus($shipment->order, $shipment, $status, $userId);
            }
        }

        return $shipment->refresh();
    }

    private function ensureCanSend(EcommerceOrder $order, EcommerceShipment $shipment): void
    {
        if (! in_array($order->order_status, self::SENDABLE_ORDERS, true)) {
            throw ValidationException::withMessages(['order' => 'Confirm the order before sending its parcel.']);
        }
        if (! $this->canSend($shipment)) {
            throw ValidationException::withMessages(['courier' => 'This shipment was already sent.']);
        }
        if ((float) data_get($order->metadata, 'cod.advance', 0) > 0
            && data_get($order->metadata, 'payment_submission.status') === 'pending_review') {
            throw ValidationException::withMessages(['payment' => 'Check the advance payment first, so the courier collects the right amount.']);
        }
    }

    /** @return Collection<int, EcommerceShipment> */
    private function parcelsToSend(EcommerceOrder $order, ?int $userId): Collection
    {
        if (! in_array($order->order_status, self::SENDABLE_ORDERS, true)) {
            throw ValidationException::withMessages(['order' => 'Only confirmed orders with something left to send.']);
        }

        $order->load(['items.product:id,product_type', 'shipments.items']);
        $packed = $order->shipments->where('status', '!=', 'cancelled')->flatMap->items->groupBy('order_item_id')->map->sum('quantity');
        $separate = (bool) data_get($order->metadata, 'shipping.separate_parcels');

        $order->items
            ->filter(fn (EcommerceOrderItem $item): bool => $item->product?->product_type !== 'digital')
            ->map(fn (EcommerceOrderItem $item): array => [
                'seller_id' => $separate ? (int) $item->seller_id : 0,
                'order_item_id' => $item->id,
                'quantity' => (int) $item->quantity - (int) $item->cancelled_quantity - (int) ($packed[$item->id] ?? 0),
            ])
            ->where('quantity', '>', 0)
            ->groupBy('seller_id')
            ->each(fn (Collection $items) => $this->shipments->create($order, [
                'status' => 'ready_to_ship', 'items' => $items->all(),
            ], $userId));

        return $order->shipments()->orderBy('id')->get()
            ->filter(fn (EcommerceShipment $shipment): bool => $this->canSend($shipment) && blank($shipment->tracking_number))
            ->values();
    }

    private function isUnanswered(EcommerceShipment $shipment): bool
    {
        return $shipment->courier_state === CourierUpdate::BOOKING
            && ($shipment->courier_error !== null || $shipment->updated_at?->lt(now()->subMinutes(2)));
    }

    private function isCod(EcommerceOrder $order): bool
    {
        return data_get($order->metadata, 'cod') !== null
            || data_get($order->metadata, 'payment_method_type') === 'cash'
            || $order->payment_method === EcommerceOrder::CASH_ON_DELIVERY_METHOD;
    }

    /** Unpaid, and not already being collected by another parcel. */
    private function uncollected(EcommerceOrder $order, EcommerceShipment $shipment): float
    {
        $collecting = $this->otherParcels($order, $shipment)->whereNull('cod_received_at')->sum('cod_amount');

        return round(max(0, (float) $order->activeInvoice?->due_amount - (float) $collecting), 2);
    }

    /** @return Collection<int, EcommerceShipment> */
    private function otherParcels(EcommerceOrder $order, EcommerceShipment $shipment): Collection
    {
        return $order->shipments->filter(fn (EcommerceShipment $other): bool => $other->id !== $shipment->id
            && $other->status !== 'cancelled'
            && $other->cod_amount !== null);
    }

    private function unitValue(?EcommerceOrderItem $item): float
    {
        return $item && $item->quantity > 0 ? (float) $item->line_total / (int) $item->quantity : 0.0;
    }

    private function toCurrency(float $amount, string $from, string $to, string $courier): float
    {
        if ($amount <= 0 || $from === $to) {
            return $amount;
        }

        // Saved rates say how much one unit of the reference currency is worth.
        $rates = Currency::query()->active()->whereIn('code', [$from, $to])->pluck('exchange_rate', 'code');
        $rate = fn (string $code): float => $code === CurrencyService::REFERENCE_CURRENCY ? 1.0 : (float) ($rates[$code] ?? 0);
        if ($rate($from) <= 0 || $rate($to) <= 0) {
            throw new CourierException("{$courier} collects cash in {$to}. Add {$to} with an exchange rate in Currencies first.");
        }

        return round($amount * $rate($to) / $rate($from));
    }
}
