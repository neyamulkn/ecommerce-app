<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
        'client_secret' => env('GOOGLE_CLIENT_SECRET'),
        'redirect' => env('GOOGLE_REDIRECT_URI'),
    ],

    'facebook' => [
        'client_id' => env('FACEBOOK_CLIENT_ID'),
        'client_secret' => env('FACEBOOK_CLIENT_SECRET'),
        'redirect' => env('FACEBOOK_REDIRECT_URI'),
    ],

    'meta' => [
        'graph_api_version' => env('META_GRAPH_API_VERSION', 'v23.0'),
    ],

    'translation' => [
        'provider' => env('TRANSLATION_PROVIDER', 'mymemory'),
        'google' => [
            'key' => env('GOOGLE_TRANSLATE_KEY'),
        ],
        'microsoft' => [
            'key' => env('MICROSOFT_TRANSLATOR_KEY'),
            'region' => env('MICROSOFT_TRANSLATOR_REGION'),
            'endpoint' => env('MICROSOFT_TRANSLATOR_ENDPOINT', 'https://api.cognitive.microsofttranslator.com'),
        ],
        'deepl' => [
            'key' => env('DEEPL_API_KEY'),
            'endpoint' => env('DEEPL_API_ENDPOINT', 'https://api-free.deepl.com/v2'),
        ],
        'libretranslate' => [
            'url' => env('LIBRETRANSLATE_URL'),
            'key' => env('LIBRETRANSLATE_KEY'),
        ],
        'mymemory' => [
            'email' => env('MYMEMORY_EMAIL'),
            'key' => env('MYMEMORY_KEY'),
        ],
    ],

    'http' => [
        'ca_bundle' => env('HTTP_CA_BUNDLE'),
    ],

];
