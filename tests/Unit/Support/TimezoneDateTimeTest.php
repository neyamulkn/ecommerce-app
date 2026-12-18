<?php

namespace Tests\Unit\Support;

use App\Support\TimezoneDateTime;
use PHPUnit\Framework\TestCase;

class TimezoneDateTimeTest extends TestCase
{
    public function test_local_datetime_is_stored_as_one_utc_instant_and_displayed_locally(): void
    {
        $utc = TimezoneDateTime::toUtc('2026-08-28T22:00', 'Asia/Dhaka', 'Y-m-d\TH:i');

        $this->assertSame('2026-08-28 16:00:00', $utc->format('Y-m-d H:i:s'));
        $this->assertSame(
            '2026-08-28 12:00:00',
            TimezoneDateTime::forDisplay($utc, 'America/New_York')->format('Y-m-d H:i:s'),
        );
    }

}
