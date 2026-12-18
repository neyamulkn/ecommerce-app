<?php

namespace App\Services\Installation;

use App\Models\Role;
use App\Models\User;
use App\Services\PublicStorageLinkService;
use App\Services\SiteSettingService;
use Database\Seeders\DemoDataSeeder;
use Throwable;

class GoFlyInstallationSetup implements ProjectInstallationSetup
{
    public function __construct(private readonly PublicStorageLinkService $storageLink) {}

    public function configure(array $admin, array $state): void
    {
        $user = User::query()->updateOrCreate(
            ['email' => strtolower($admin['email'])],
            [
                'name' => $admin['name'],
                'password' => $admin['password'],
                'user_type' => 'admin',
                'status' => 'active',
                'email_verified_at' => now(),
            ],
        );

        $role = Role::query()->where('slug', 'super-admin')->firstOrFail();
        $user->roles()->syncWithoutDetaching([$role->id]);

        $application = (array) ($state['application'] ?? []);
        $siteName = (string) ($application['name'] ?? config('app.name'));
        $siteUrl = (string) ($application['url'] ?? config('app.url'));
        $timezone = (string) ($application['timezone'] ?? 'UTC');
        $siteSettings = (array) site_settings('site_settings', []);

        SiteSettingService::updateOrCreate('site_name', $siteName, 'en');
        SiteSettingService::updateOrCreate('site_settings', array_replace($siteSettings, [
            'site_name' => $siteName,
            'site_url' => $siteUrl,
            'business_timezone' => $timezone,
        ]));
        SiteSettingService::updateOrCreate('app_version', (string) config('runtime.release', '1.0.0'));
    }

    public function preparePublicStorage(): void
    {
        try {
            $this->storageLink->createOrRebuild();
        } catch (Throwable) {
            // Hosts without symlink support use the application's storage fallback.
        }
    }

    public function demoSeeder(): string
    {
        return DemoDataSeeder::class;
    }
}
