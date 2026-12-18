<?php

namespace App\Support\Runtime;

use App\Models\InstalledPackage;
use App\Services\Packages\PackageStatusService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Schema;

class RuntimeEntitlementReconciler
{
    public function __construct(private readonly PackageStatusService $packages) {}

    /**
     * @param  array<int, array<string, mixed>>  $entitlements
     */
    public function reconcile(array $entitlements): void
    {
        if (! Schema::hasTable('installed_packages')) {
            return;
        }

        $byPackage = collect($entitlements)->keyBy(
            fn (array $package): string => ($package['type'] ?? '').':'.($package['slug'] ?? ''),
        );

        InstalledPackage::query()
            ->where('source', 'authority')
            ->get()
            ->each(function (InstalledPackage $installed) use ($byPackage): void {
                $key = $installed->package_type.':'.$installed->slug;
                $entitlement = $byPackage->get($key);
                $expiresAt = is_array($entitlement) ? ($entitlement['expires_at'] ?? null) : null;
                $active = is_array($entitlement)
                    && (bool) ($entitlement['active'] ?? false)
                    && ($expiresAt === null || Carbon::parse((string) $expiresAt)->isFuture());
                $reportedStatus = strtolower((string) ($entitlement['status'] ?? ''));
                $inactiveStatus = in_array($reportedStatus, [
                    InstalledPackage::ENTITLEMENT_EXPIRED,
                    InstalledPackage::ENTITLEMENT_REVOKED,
                    InstalledPackage::ENTITLEMENT_BLOCKED,
                    InstalledPackage::ENTITLEMENT_VERIFICATION_REQUIRED,
                ], true)
                    ? $reportedStatus
                    : InstalledPackage::ENTITLEMENT_EXPIRED;
                $installed->forceFill([
                    'entitlement_status' => $active
                        ? InstalledPackage::ENTITLEMENT_ACTIVE
                        : ($entitlement === null
                            ? InstalledPackage::ENTITLEMENT_REVOKED
                            : $inactiveStatus),
                    'entitled_until' => $expiresAt,
                    'entitlement_last_verified_at' => now(),
                ])->save();
            });

        $this->packages->forget();
    }
}
