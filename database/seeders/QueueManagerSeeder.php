<?php

namespace Database\Seeders;

use App\Services\Queue\QueueSettingsService;
use Illuminate\Database\Seeder;

class QueueManagerSeeder extends Seeder
{
    public function run(): void
    {
        app(QueueSettingsService::class)->resetDefaults();
    }
}
