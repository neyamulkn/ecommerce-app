<?php

namespace Modules\HRM\Console\Commands;

use Illuminate\Console\Command;
use Modules\HRM\Services\AttendanceService;

class MarkAbsentEmployees extends Command
{
    protected $signature = 'hrm:mark-absentees {--date=}';

    protected $description = 'Auto-mark active employees with no attendance record as absent for a working day';

    public function handle(AttendanceService $attendance): int
    {
        $date = $this->option('date') ?: now()->subDay()->toDateString();
        $count = $attendance->autoMarkAbsentees($date);

        $this->info("Marked {$count} employee(s) absent for {$date}.");

        return self::SUCCESS;
    }
}
