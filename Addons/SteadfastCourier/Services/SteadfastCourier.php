<?php

namespace Addons\SteadfastCourier\Services;

use Illuminate\Support\Str;
use Modules\Ecommerce\Contracts\CourierProvider;
use Modules\Ecommerce\Data\CourierParcel;
use Modules\Ecommerce\Data\CourierUpdate;
use Modules\Ecommerce\Exceptions\CourierException;
use Modules\Ecommerce\Models\EcommerceShipment;

class SteadfastCourier implements CourierProvider
{
    public const KEY = 'steadfast';

    private const MAXIMUM_CASH = 1_000_000;

    public function __construct(
        private readonly SteadfastSettings $settings,
        private readonly SteadfastClient $client,
    ) {}

    public function key(): string
    {
        return self::KEY;
    }

    public function name(): string
    {
        return 'Steadfast';
    }

    public function ready(): bool
    {
        return $this->settings->complete();
    }

    public function currency(): string
    {
        return 'BDT';
    }

    public function book(CourierParcel $parcel): CourierUpdate
    {
        $phone = preg_replace('/^(?:00)?88(?=01)/', '', preg_replace('/\D+/', '', $parcel->phone));
        if (! preg_match('/^01\d{9}$/', $phone)) {
            throw new CourierException('Steadfast needs an 11 digit Bangladeshi mobile number (01XXXXXXXXX).');
        }
        if (mb_strlen($parcel->address) < 5) {
            throw new CourierException('This order has no full delivery address.');
        }
        if ($parcel->codAmount > self::MAXIMUM_CASH) {
            throw new CourierException('Steadfast collects at most BDT 1,000,000 for one parcel.');
        }

        $consignment = $this->client->createOrder(array_filter([
            'invoice' => $parcel->number,
            'recipient_name' => Str::limit($parcel->name, 100, ''),
            'recipient_phone' => $phone,
            'recipient_address' => Str::limit($parcel->address, 490, ''),
            'cod_amount' => $parcel->codAmount,
            'note' => Str::limit((string) $parcel->note, 480, ''),
            'item_description' => Str::limit((string) $parcel->description, 250, ''),
            'total_lot' => $parcel->quantity,
        ], fn (mixed $value): bool => $value !== ''));

        $update = $this->update((string) ($consignment['status'] ?? 'in_review'));

        return new CourierUpdate(
            state: $update->state,
            label: $update->label,
            reference: (string) $consignment['consignment_id'],
            trackingNumber: $consignment['tracking_code'] ?? null,
            trackingUrl: $consignment['tracking_link'] ?? null,
        );
    }

    public function status(EcommerceShipment $shipment): CourierUpdate
    {
        return $this->update($this->client->status($shipment->courier_reference
            ? "/status_by_cid/{$shipment->courier_reference}"
            : "/status_by_invoice/{$shipment->shipment_number}"));
    }

    public function update(string $status): CourierUpdate
    {
        $status = Str::snake(strtolower(trim($status)));

        return new CourierUpdate(match ($status) {
            'in_review' => CourierUpdate::BOOKED,
            'pending' => CourierUpdate::IN_TRANSIT,
            // The rider's word, not confirmed by Steadfast yet.
            'delivered_approval_pending', 'partial_delivered_approval_pending',
            'cancelled_approval_pending', 'unknown_approval_pending' => CourierUpdate::IN_TRANSIT,
            'delivered' => CourierUpdate::DELIVERED,
            'partial_delivered' => CourierUpdate::PARTIAL,
            'cancelled' => CourierUpdate::RETURNED,
            // Held, lost, damaged or a word we do not know: somebody has to look.
            default => CourierUpdate::ON_HOLD,
        }, Str::of($status)->replace('_', ' ')->ucfirst()->toString());
    }
}
