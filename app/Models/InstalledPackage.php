<?php

namespace App\Models;

use App\Services\Packages\PackageStatusService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

class InstalledPackage extends Model
{
    public const TYPE_MODULE = 'module';

    public const TYPE_ADDON = 'addon';

    public const TYPE_THEME = 'theme';

    public const STATUS_ENABLED = 'enabled';

    public const STATUS_DISABLED = 'disabled';

    public const STATUS_UNINSTALLED = 'uninstalled';

    public const ENTITLEMENT_ACTIVE = 'active';

    public const ENTITLEMENT_EXPIRED = 'expired';

    public const ENTITLEMENT_REVOKED = 'revoked';

    public const ENTITLEMENT_BLOCKED = 'blocked';

    public const ENTITLEMENT_VERIFICATION_REQUIRED = 'verification_required';

    protected $table = 'installed_packages';

    protected $attributes = [
        'package_type' => self::TYPE_MODULE,
    ];

    protected $fillable = [
        'package_type',
        'slug',
        'name',
        'version',
        'provider',
        'status',
        'scope',
        'module_slug',
        'type',
        'source',
        'sort_order',
        'dependencies',
        'metadata',
        'settings',
        'entitlement_status',
        'entitled_until',
        'entitlement_last_verified_at',
        'installed_at',
        'enabled_at',
        'disabled_at',
        'uninstalled_at',
        'last_updated_at',
    ];

    protected $casts = [
        'dependencies' => 'array',
        'metadata' => 'array',
        'settings' => 'array',
        'entitled_until' => 'datetime',
        'entitlement_last_verified_at' => 'datetime',
        'installed_at' => 'datetime',
        'enabled_at' => 'datetime',
        'disabled_at' => 'datetime',
        'uninstalled_at' => 'datetime',
        'last_updated_at' => 'datetime',
    ];

    public function isEnabled(): bool
    {
        return $this->status === self::STATUS_ENABLED;
    }

    public function isRuntimeAllowed(): bool
    {
        return $this->isEnabled() && $this->hasUsableEntitlement();
    }

    public function hasUsableEntitlement(): bool
    {
        if ($this->source !== 'authority') {
            return true;
        }

        if (in_array($this->entitlement_status, [
            self::ENTITLEMENT_EXPIRED,
            self::ENTITLEMENT_REVOKED,
            self::ENTITLEMENT_BLOCKED,
            self::ENTITLEMENT_VERIFICATION_REQUIRED,
        ], true)) {
            return false;
        }

        return ! $this->entitled_until || $this->entitled_until->isFuture();
    }

    public function scopeModules(Builder $query): Builder
    {
        return $query->where('package_type', self::TYPE_MODULE);
    }

    public function scopeAddons(Builder $query): Builder
    {
        return $query->where('package_type', self::TYPE_ADDON);
    }

    public function scopeThemes(Builder $query): Builder
    {
        return $query->where('package_type', self::TYPE_THEME);
    }

    public function scopeEnabled(Builder $query): Builder
    {
        return $query->where('status', self::STATUS_ENABLED);
    }

    public function scopeInstalled(Builder $query): Builder
    {
        return $query->where('status', '!=', self::STATUS_UNINSTALLED);
    }

    protected static function booted(): void
    {
        $forget = static function (): void {
            app(PackageStatusService::class)->forget();
        };

        static::saved($forget);
        static::deleted($forget);
    }
}
