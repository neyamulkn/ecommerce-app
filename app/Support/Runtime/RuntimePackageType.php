<?php

namespace App\Support\Runtime;

use App\Models\InstalledPackage;
use Illuminate\Http\Request;

/**
 * Maps the three package kinds the central portal distributes (modules, addons, themes)
 * to their admin routes, catalog collections, labels and manifest files.
 */
final class RuntimePackageType
{
    public const TYPES = [InstalledPackage::TYPE_MODULE, InstalledPackage::TYPE_ADDON, InstalledPackage::TYPE_THEME];

    public static function fromRequest(Request $request): string
    {
        return match (true) {
            $request->is('api/v1/admin/addon-manager', 'api/v1/admin/addon-manager/*') => InstalledPackage::TYPE_ADDON,
            $request->is('api/v1/admin/theme-manager', 'api/v1/admin/theme-manager/*') => InstalledPackage::TYPE_THEME,
            default => InstalledPackage::TYPE_MODULE,
        };
    }

    /** Key of the type's list in the catalog: modules, addons or themes. */
    public static function collection(string $type): string
    {
        return $type.'s';
    }

    public static function label(string $type): string
    {
        return ucfirst($type);
    }

    /** module.json, addon.json or theme.json. */
    public static function manifestName(string $type): string
    {
        return $type.'.json';
    }
}
