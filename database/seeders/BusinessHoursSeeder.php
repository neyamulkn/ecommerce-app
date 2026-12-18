<?php

namespace Database\Seeders;

use App\Services\SiteSettingService;
use App\Support\BusinessHours;
use Illuminate\Database\Seeder;

class BusinessHoursSeeder extends Seeder
{
    public function run(): void
    {
        $settings = site_settings('site_settings', [], null, false);
        $settings = is_array($settings) ? $settings : [];
        SiteSettingService::updateOrCreate('site_settings', array_replace(BusinessHours::defaults(), $settings));
        SiteSettingService::forgetCache('site_settings');
    }
}
