<?php

namespace Modules\Ecommerce\Exceptions;

use RuntimeException;

/** The message is shown to staff. */
class CourierException extends RuntimeException
{
    /**
     * @param  bool  $uncertain  No answer came back, so the courier may have accepted the parcel.
     * @param  bool  $account  The account or its keys were refused, so asking about other parcels will not help.
     */
    public function __construct(string $message, public readonly bool $uncertain = false, public readonly bool $account = false)
    {
        parent::__construct($message);
    }
}
