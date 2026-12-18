<?php

use App\Support\DeploymentUrl;

$appEnv = env('APP_ENV', 'production');

$allowedOriginPatterns = $appEnv === 'local'
    ? [
        '#^https?://localhost(?::\d+)?$#i',
        '#^https?://127\.0\.0\.1(?::\d+)?$#i',
        '#^https?://.+\.test(?::\d+)?$#i',
    ]
    : [];

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],
    'allowed_methods' => ['*'],
    'allowed_origins' => DeploymentUrl::allowedOrigins(),
    'allowed_origins_patterns' => $allowedOriginPatterns,
    'allowed_headers' => ['*'],
    'exposed_headers' => [],
    'max_age' => 0,
    'supports_credentials' => true,
];
