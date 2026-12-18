<?php

namespace Modules\Conversations\Services;

use App\Support\PhoneNumber;

class PhoneService
{
    public function normalize(?string $phone): ?string
    {
        return PhoneNumber::normalize($phone);
    }

    public function candidates(?string $phone): array
    {
        return PhoneNumber::candidates($phone);
    }

    public function matches(?string $left, ?string $right): bool
    {
        return PhoneNumber::matches($left, $right);
    }
}
