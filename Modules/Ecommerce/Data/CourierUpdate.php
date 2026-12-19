<?php

namespace Modules\Ecommerce\Data;

/** What a courier says about a parcel, in words every courier shares. */
final readonly class CourierUpdate
{
    /** A booking was sent and its answer is not known yet. */
    public const BOOKING = 'booking';

    public const BOOKED = 'booked';

    public const IN_TRANSIT = 'in_transit';

    public const ON_HOLD = 'on_hold';

    public const DELIVERED = 'delivered';

    /** The customer kept only some of the items. */
    public const PARTIAL = 'partial';

    /** Refused or not delivered: the parcel comes back to the shop. */
    public const RETURNED = 'returned';

    /** States that can still change. */
    public const OPEN = [self::BOOKED, self::IN_TRANSIT, self::ON_HOLD];

    public function __construct(
        public string $state,
        /** The courier's own words. */
        public string $label,
        public ?string $reference = null,
        public ?string $trackingNumber = null,
        public ?string $trackingUrl = null,
    ) {}
}
