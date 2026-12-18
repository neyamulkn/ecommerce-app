<?php

declare(strict_types=1);

$root = dirname(__DIR__);
$environmentFile = $root.DIRECTORY_SEPARATOR.'.env';
$exampleFile = $root.DIRECTORY_SEPARATOR.'.env.example';

foreach ([
    $root.'/storage/app/.runtime',
    $root.'/storage/framework/cache/data',
    $root.'/storage/framework/sessions',
    $root.'/storage/framework/views',
    $root.'/storage/logs',
    $root.'/bootstrap/cache',
] as $directory) {
    if (! is_dir($directory)) {
        @mkdir($directory, 0775, true);
    }
}

if (! is_file($environmentFile) && is_file($exampleFile)) {
    @copy($exampleFile, $environmentFile);
}

if (is_file($environmentFile) && is_writable($environmentFile)) {
    $contents = (string) file_get_contents($environmentFile);

    if (preg_match('/^APP_KEY=\s*$/m', $contents) === 1) {
        $key = 'base64:'.base64_encode(random_bytes(32));
        $updated = preg_replace('/^APP_KEY=\s*$/m', 'APP_KEY='.$key, $contents, 1);

        if (is_string($updated)) {
            @file_put_contents($environmentFile, $updated, LOCK_EX);
        }
    }
}
