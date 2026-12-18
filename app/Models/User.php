<?php

namespace App\Models;

use App\Notifications\CustomerEmailVerificationNotification;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail as MustVerifyEmailContract;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Facades\Cache;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable implements MustVerifyEmailContract
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    private ?bool $isSuperAdminCache = null;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'username',
        'email',
        'phone',
        'photo',
        'password',
        'user_type',
        'temp_password',
        'reset_key',
        'status',
        'timezone',
    ];

    protected $appends = [
        'photo_url',
    ];

    public function getPhotoUrlAttribute(): ?string
    {
        if (empty($this->photo)) {
            return null;
        }

        if (filter_var($this->photo, FILTER_VALIDATE_URL)) {
            return $this->photo;
        }

        return asset('storage/'.ltrim($this->photo, '/'));
    }

    public function roles()
    {
        return $this->belongsToMany(Role::class, 'user_roles');
    }

    public function getPermissionKeys(): array
    {
        return Cache::remember("user_permissions_{$this->id}", 3600, function () {
            return Permission::query()
                ->join('role_permissions', 'permissions.id', '=', 'role_permissions.permission_id')
                ->join('user_roles', 'role_permissions.role_id', '=', 'user_roles.role_id')
                ->join('roles', 'user_roles.role_id', '=', 'roles.id')
                ->where('user_roles.user_id', $this->id)
                ->where('roles.is_active', true)
                ->where('permissions.status', true)
                ->distinct()
                ->orderBy('permissions.permission_key')
                ->pluck('permissions.permission_key')
                ->toArray();
        });
    }

    public function hasPermission($permissionKey): bool
    {
        if ($this->isSuperAdmin()) {
            return true;
        }

        return in_array($permissionKey, $this->getPermissionKeys(), true);
    }

    public function isSuperAdmin(): bool
    {
        return $this->isSuperAdminCache ??= $this->roles()
            ->where('slug', 'super-admin')
            ->exists();
    }

    public function notificationRecipients()
    {
        return $this->hasMany(NotificationUser::class);
    }

    public function customer(): HasOne
    {
        return $this->hasOne(Customer::class, 'portal_user_id');
    }

    public function blogPosts(): HasMany
    {
        return $this->hasMany(BlogPost::class, 'author_id');
    }

    public function sendEmailVerificationNotification(): void
    {
        $this->notify(new CustomerEmailVerificationNotification);
    }

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'phone_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'password' => 'hashed',
        ];
    }
}
