<?php

namespace App\Support\Runtime;

/**
 * Local development installs without a license: the installer skips the license step and the
 * site runs without a license certificate. Only honoured when APP_ENV=local and
 * RUNTIME_LOCAL_INSTALL=true, so it can never switch licensing off on a live server.
 */
final class LocalInstallMode
{
    public static function enabled(): bool
    {
        return app()->environment('local') && (bool) config('runtime.local_install_without_license', false);
    }
}
