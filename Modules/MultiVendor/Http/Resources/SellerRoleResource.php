<?php

namespace Modules\MultiVendor\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SellerRoleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $isOwnerRole = $this->slug === 'seller-owner';

        return [
            'id' => $this->id,
            'name' => $this->name,
            'description' => $this->description,
            'is_active' => (bool) $this->is_active,
            'is_system' => $isOwnerRole,
            'members_count' => $isOwnerRole ? 1 : (int) ($this->members_count ?? 0),
            'permission_ids' => $this->whenLoaded('permissions', fn () => $this->permissions->pluck('id')->values()->all()),
            'permissions' => $this->whenLoaded('permissions', fn () => $this->permissions->map(fn ($permission): array => [
                'id' => $permission->id,
                'key' => $permission->permission_key,
                'name' => $permission->name,
            ])->values()->all()),
        ];
    }
}
