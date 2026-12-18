<?php

namespace App\Events;

class ShortLinkClicked
{
    public function __construct(public readonly int $shortLinkId) {}
}
