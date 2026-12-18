<?php

namespace Database\Seeders;

use App\Models\SeoSetting;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class SeoSettingsSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $seoData = [
            [
                'page' => 'home',
                'language' => 'en',
                'title' => 'Home - Laravel React Admin',
                'description' => 'Welcome to our Laravel React Admin panel. Manage your application efficiently.',
                'keywords' => 'laravel, react, admin, dashboard',
                'og_title' => 'Home - Laravel React Admin',
                'og_description' => 'Welcome to our Laravel React Admin panel.',
                'robots' => 'index,follow',
            ],
            [
                'page' => 'about',
                'language' => 'en',
                'title' => 'About Us - Laravel React Admin',
                'description' => 'Learn more about our Laravel React Admin application.',
                'keywords' => 'about, laravel, react, admin',
                'og_title' => 'About Us - Laravel React Admin',
                'og_description' => 'Learn more about our application.',
                'robots' => 'index,follow',
            ],
            [
                'page' => 'contact',
                'language' => 'en',
                'title' => 'Contact Us - Laravel React Admin',
                'description' => 'Get in touch with us through our contact page.',
                'keywords' => 'contact, laravel, react, admin',
                'og_title' => 'Contact Us - Laravel React Admin',
                'og_description' => 'Get in touch with us.',
                'robots' => 'index,follow',
            ],
        ];

        foreach ($seoData as $data) {
            SeoSetting::updateOrCreate(
                ['page' => $data['page'], 'language' => $data['language']],
                $data
            );
        }
    }
}
