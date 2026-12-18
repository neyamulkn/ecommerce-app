<?php

namespace Modules\Conversations\Database\Seeders;

use Illuminate\Database\Seeder;

class DemoDataSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(ConversationAutomationDemoSeeder::class);
    }
}
