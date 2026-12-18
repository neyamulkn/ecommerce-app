<?php

namespace App\Services;

use App\Models\UpdateInstallation;

class UpdateInstallationService
{
    public const STATUS_ACTIVE = 'active';

    public const STATUS_PENDING = 'pending';

    public const STATUS_BLOCKED = 'blocked';

    public function findForValidation(string $purchaseCode, string $domain): ?UpdateInstallation
    {
        return UpdateInstallation::query()
            ->where('purchase_code', trim($purchaseCode))
            ->where('normalized_domain', $this->normalizeDomain($domain))
            ->first();
    }

    public function findByPurchaseCode(string $purchaseCode): ?UpdateInstallation
    {
        return UpdateInstallation::query()
            ->where('purchase_code', trim($purchaseCode))
            ->first();
    }

    public function recordCheck(UpdateInstallation $installation, string $currentVersion, ?string $ipAddress = null): UpdateInstallation
    {
        $installation->forceFill([
            'current_version' => trim($currentVersion),
            'last_check_at' => now(),
            'last_check_ip' => $this->nullableString($ipAddress),
        ])->save();

        return $installation->refresh();
    }

    public function createPendingInstallation(string $purchaseCode, string $domain, string $currentVersion, ?string $ipAddress = null): UpdateInstallation
    {
        return UpdateInstallation::create([
            'purchase_code' => trim($purchaseCode),
            'domain' => trim($domain),
            'normalized_domain' => $this->normalizeDomain($domain),
            'current_version' => trim($currentVersion),
            'domain_active' => false,
            'activation_status' => self::STATUS_PENDING,
            'last_check_at' => now(),
            'last_check_ip' => $this->nullableString($ipAddress),
        ]);
    }

    public function normalizeDomain(string $domain): string
    {
        $domain = trim($domain);

        if ($domain === '') {
            return '';
        }

        if (! str_contains($domain, '://')) {
            $domain = 'https://'.$domain;
        }

        $host = (string) parse_url($domain, PHP_URL_HOST);

        return strtolower((string) preg_replace('/^www\./', '', $host));
    }

    protected function nullableString(mixed $value): ?string
    {
        $value = trim((string) $value);

        return $value === '' ? null : $value;
    }
}
