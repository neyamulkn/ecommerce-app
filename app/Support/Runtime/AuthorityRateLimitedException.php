<?php

namespace App\Support\Runtime;

use RuntimeException;

class AuthorityRateLimitedException extends RuntimeException
{
    public function __construct(public readonly int $retryAfter)
    {
        parent::__construct(
            "Too many verification attempts. Please wait {$retryAfter} seconds before trying again.",
        );
    }
}
