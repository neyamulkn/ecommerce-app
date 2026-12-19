<?php

namespace App\Support\Payments;

use RuntimeException;

/** The message is shown to staff, and to customers who try to pay: no keys, links or technical details. */
class GatewayException extends RuntimeException
{
    /** @param  bool  $uncertain  No clear answer came back, so the gateway may have done what was asked. */
    public function __construct(string $message, public readonly bool $uncertain = false)
    {
        parent::__construct($message);
    }
}
