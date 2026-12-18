<?php

namespace App\Contracts;

/**
 * Lets a module add settings to the storefront's site settings, which every page already gets on load
 * (and caches), so modules need no request of their own. Tag the class with self::TAG.
 * Return only values that are safe for every visitor to see.
 */
interface PublicSettingsProvider
{
    public const TAG = 'frontend.public-settings';

    /** @return array<string, mixed> merged into the site settings payload, e.g. ['ecommerce' => [...]] */
    public function publicSettings(): array;
}
