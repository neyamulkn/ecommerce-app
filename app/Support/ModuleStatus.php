<?php

namespace App\Support;

use App\Services\Packages\PackageStatusService;

class ModuleStatus
{
    public static function enabled(string $slug): bool
    {
        return app(PackageStatusService::class)->isRuntimeAllowed($slug);
    }
}
