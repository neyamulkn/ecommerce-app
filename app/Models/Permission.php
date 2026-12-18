<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use App\Services\CacheManagementService;

class Permission extends Model
{
    protected static function booted()
    {
        static::saved(function () {
            CacheManagementService::refreshSidebarAccessCache();
        });

        static::deleted(function () {
            CacheManagementService::refreshSidebarAccessCache();
        });
    }
    protected $fillable = [
        'module_id', 'permission_key', 'name', 'action', 'status',
    ];

    public function module(): BelongsTo
    {
        return $this->belongsTo(Module::class);
    }

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'role_permissions');
    }
}
