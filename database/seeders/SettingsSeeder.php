<?php

namespace Database\Seeders;

use App\Models\Currency;
use App\Models\SiteSetting;
use App\Services\CustomerPortalSettingsService;
use App\Services\FinanceSettingsService;
use App\Support\BusinessHours;
use Illuminate\Database\Seeder;

class SettingsSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $defaultCurrency = Currency::query()
            ->active()
            ->where('is_base', true)
            ->value('code') ?: 'USD';

        $settings = [
            ['key' => 'site_name',  'value' => 'Travelsuiteerp', 'lang' => 'en'],
            ['key' => 'default_language', 'value' => 'en'],
            [
                'key' => 'site_settings',
                'value' => [
                    'site_url' => config('app.url'),
                    'site_name' => 'Travelsuiteerp',
                    'site_tagline' => '',
                    'company_legal_name' => '',
                    'business_registration_number' => '',
                    'tax_id' => '',
                    'contact_email' => 'hello@egenslab.com',
                    'support_email' => 'hello@egenslab.com',
                    'sales_email' => 'hello@egenslab.com',
                    'phone' => '+8801790-224045',
                    'whatsapp_number' => '+8801790-224045',
                    'emergency_contact_number' => '+8801723826340',
                    'office_address' => 'House 168/170, Road 02, Avenue 01, Mirpur DOHS, Dhaka, Bangladesh.',
                    'business_timezone' => 'UTC',
                    ...BusinessHours::defaults(),
                    'currency' => $defaultCurrency,
                    'default_country' => 'BD',
                    'default_language' => 'en',
                    'date_format' => 'M d, Y',
                    'time_format' => 'h:i A',
                    'compact_mode' => false,
                    'show_address_hints' => true,
                ],
            ],
            [
                'key' => CustomerPortalSettingsService::KEY,
                'value' => CustomerPortalSettingsService::DEFAULTS,
            ],
            ['key' => 'app_version', 'value' => '1.0.0'],
            [
                'key' => 'finance_settings',
                'value' => FinanceSettingsService::DEFAULTS,
            ],
            ['key' => 'purchase_code', 'value' => env('SYSTEM_UPDATE_PURCHASE_CODE', '')],
            ['key' => 'media_settings',
                'value' => [
                    'disk' => 'public',
                    'storage' => [
                        'public' => [
                            'root' => 'app/public',
                            'url' => '/storage',
                            'visibility' => 'public',
                        ],
                        'local' => [
                            'root' => 'app/private',
                            'url' => '',
                        ],
                        's3' => [
                            'provider' => 'aws',
                            'key' => '',
                            'secret' => '',
                            'region' => 'us-east-1',
                            'bucket' => '',
                            'url' => '',
                            'endpoint' => '',
                            'use_path_style_endpoint' => false,
                        ],
                    ],
                    'optimization' => [
                        'enabled' => true,
                        'convert_to_webp' => true,
                        'quality' => 75,
                        'resize_large' => true,
                        'generate_thumbnail' => true,
                    ],
                    'resize' => [
                        'enabled' => true,
                        'sizes' => [
                            'large' => 2000,
                            'medium' => 1000,
                            'small' => 500,
                            'thumbnail' => 300,
                        ],
                        'thumb_height' => 300,
                        'keep_aspect_ratio' => true,
                        'prevent_upsize' => true,
                    ],
                    'upload' => [
                        'max_upload_size' => 25,
                        'max_image_size' => null,
                        'max_video_size' => null,
                        'max_audio_size' => null,
                        'max_document_size' => null,
                        'max_archive_size' => null,
                        'allowed_image_types' => ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'avif'],
                        'allowed_video_types' => ['mp4', 'webm', 'mov', 'avi', 'mkv', 'm4v'],
                        'allowed_audio_types' => ['mp3', 'wav', 'ogg', 'm4a', 'aac'],
                        'allowed_document_types' => ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'rtf'],
                        'allowed_archive_types' => ['zip', 'rar', '7z', 'tar', 'gz', 'bz2'],
                    ],
                    'watermark' => [
                        'enabled' => false,
                        'image' => null,
                        'position' => 'bottom-right',
                        'opacity' => 50,
                        'size_percentage' => 20,
                    ],
                    'folder_structure' => 'year_month',
                ],
            ],

        ];

        foreach ($settings as $setting) {
            SiteSetting::updateOrCreate(
                // Unique combination of key + lang
                ['key' => $setting['key'], 'lang' => $setting['lang'] ?? null],

                // Data to update/insert
                ['value' => $setting['value']]
            );
        }
    }
}
