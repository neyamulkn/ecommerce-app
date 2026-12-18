<?php

return [
    'purchase_code' => env('SYSTEM_UPDATE_PURCHASE_CODE', ''),
    'author_api_url' => env('SYSTEM_UPDATE_AUTHOR_API_URL', env('APP_URL', 'http://gofly-app.test').'/api/v1/update/check'), // This is the author server API endpoint for update checking.
    'package_base_url' => env('UPDATE_PACKAGE_BASE_URL', env('APP_URL', 'http://gofly-app.test').'/version-file'), // This is the base URL where ZIP files are downloaded from.
    'download_timeout' => (int) env('SYSTEM_UPDATE_DOWNLOAD_TIMEOUT', 120),
    'stale_temp_hours' => (int) env('SYSTEM_UPDATE_STALE_TEMP_HOURS', 24),
    'releases' => [
        // if user current version 1.0.0 then next version 2
        [
            'target_version' => '2.0.0',
            'min_required_version' => '1.0.0',
            'package' => 'update-v2.0.0.zip',
            'download_url' => 'http://gofly-app.test/version-file/update-v2.0.0.zip', // download_url if different source url otherwise work package_base_url
            'changelog' => [
                'Database schema improvements for v2.',
                'Data cleanup for legacy records.',
            ],
            'instructions' => [
                'Take a full file backup before starting the update.',
                'Confirm your PHP version and required extensions match the release notes.',
                'Keep the updater page open until the success message appears.',
                'After the update, clear any CDN or browser cache before reviewing the site.',
            ],
        ],
        // if user current version 2.0.0 then next version 3
        [
            'target_version' => '3.0.0',
            'min_required_version' => '2.0.0',
            'package' => 'update-v3.0.0.zip',
            'changelog' => [
                'Release with newer features.',
                'Database updates for v3.',
            ],
            'instructions' => [
                'Back up application files and uploaded files before installing this release.',
                'Make sure v2.0.0 is already installed before applying this sequential package.',
                'Do not close the browser while the update is running.',
                'Review admin and frontend pages after the installer finishes.',
            ],
        ],
        // last release Latest version
        [
            'target_version' => '4.0.0',
            'min_required_version' => '3.0.0',
            'package' => 'update-v4.0.0.zip',
            'changelog' => [
                'Release with newer features.',
                'Additional upgrade script execution for v4.',
            ],
            'instructions' => [
                'Create a restore point for application files before updating.',
                'Confirm no other administrator is changing settings during installation.',
                'Wait for the installer to finish file copy, migrations, and cache cleanup.',
                'Run another update check after installation if the latest release is higher.',
            ],
        ],

        [
            'target_version' => '5.0.0',
            'min_required_version' => '4.0.0',
            'package' => 'update-v5.0.0.zip',
            'changelog' => [
                'Release with newer features.',
                'Database updates for v5.',
            ],
            'instructions' => [
                'Back up the application files before installing v5.0.0.',
                'Verify the current installation meets the minimum required version.',
                'Keep the page open until installation completes.',
                'Check the update logs if the installer reports any warning or failure.',
            ],
        ],

    ],

];
