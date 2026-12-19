<?php

namespace Modules\Ecommerce\Contracts;

use Modules\Ecommerce\Data\CourierParcel;
use Modules\Ecommerce\Data\CourierUpdate;
use Modules\Ecommerce\Exceptions\CourierException;
use Modules\Ecommerce\Models\EcommerceShipment;

/** A courier company. Each one is an add-on that tags its class with self::TAG. */
interface CourierProvider
{
    public const TAG = 'ecommerce.couriers';

    /** Stored on shipments, so it must never change. */
    public function key(): string;

    public function name(): string;

    /** Whether the shop has entered its account keys. */
    public function ready(): bool;

    /** The currency the courier collects cash in. */
    public function currency(): string;

    /** @throws CourierException */
    public function book(CourierParcel $parcel): CourierUpdate;

    /** @throws CourierException */
    public function status(EcommerceShipment $shipment): CourierUpdate;
}
