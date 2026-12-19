<?php

namespace Modules\Ecommerce\Services;

use Illuminate\Contracts\Foundation\Application;
use Modules\Ecommerce\Contracts\CourierProvider;
use Modules\Ecommerce\Data\CourierParcel;
use Modules\Ecommerce\Data\CourierUpdate;
use Modules\Ecommerce\Exceptions\CourierException;
use Modules\Ecommerce\Models\EcommerceShipment;

/**
 * A pretend courier for trying the whole flow on a developer's computer: nothing leaves the site.
 * Every check moves a parcel one step. The customer's phone decides how it ends:
 * 8 as the last digit is refused at booking, 9 is sent back, anything else is delivered.
 */
class DemoCourier implements CourierProvider
{
    public const KEY = 'demo';

    public function __construct(private readonly Application $app) {}

    public function key(): string
    {
        return self::KEY;
    }

    public function name(): string
    {
        return 'Demo courier';
    }

    public function ready(): bool
    {
        return $this->app->environment('local');
    }

    public function currency(): string
    {
        return 'BDT';
    }

    public function book(CourierParcel $parcel): CourierUpdate
    {
        if (str_ends_with($parcel->phone, '8')) {
            throw new CourierException('Demo courier does not deliver to this address.');
        }

        return new CourierUpdate(CourierUpdate::BOOKED, 'Waiting for pickup', "demo-{$parcel->number}", "DEMO-{$parcel->number}");
    }

    public function status(EcommerceShipment $shipment): CourierUpdate
    {
        if ($shipment->courier_state === CourierUpdate::BOOKED) {
            return new CourierUpdate(CourierUpdate::IN_TRANSIT, 'On the way');
        }

        return str_ends_with((string) $shipment->order?->customer_phone, '9')
            ? new CourierUpdate(CourierUpdate::RETURNED, 'Customer did not take it')
            : new CourierUpdate(CourierUpdate::DELIVERED, 'Delivered');
    }
}
