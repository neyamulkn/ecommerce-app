<?php

namespace Modules\CRM\Database\Seeders;

use Illuminate\Database\Seeder;

class DemoDataSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            CustomerSeeder::class,
            LeadSeeder::class,
            FollowUpSeeder::class,
            NoteSeeder::class,
        ]);
    }

    
}
