<?php

namespace App\Models;

use App\Services\CacheManagementService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Role extends Model
{
    protected static function booted()
    {
        static::saved(function (Role $role): void {
            if ($role->role_for === 'admin') {
                CacheManagementService::refreshSidebarAccessCache();
            }
        });

        static::deleted(function (Role $role): void {
            if ($role->role_for === 'admin') {
                CacheManagementService::refreshSidebarAccessCache();
            }
        });
    }

    protected $fillable = ['name', 'slug', 'role_for', 'seller_id', 'description', 'sort_order', 'created_by', 'is_active'];

    protected $casts = [
        'is_active' => 'boolean',
    ];

    public function permissions(): BelongsToMany
    {
        return $this->belongsToMany(Permission::class, 'role_permissions');
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'user_roles');
    }
}
