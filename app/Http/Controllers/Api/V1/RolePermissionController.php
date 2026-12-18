<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Permission;
use App\Models\RolePermission;

class RolePermissionController extends Controller
{
    public function index()
    {
        return response()->json(RolePermission::all());
    }

    public function permissions()
    {
        return response()->json(
            Permission::query()
                ->with(
                    'module:id,parent_id,name,sidebar_group,sort_order',
                    'module.parent:id,name,sidebar_group,sort_order'
                )
                ->where('status', true)
                // A page kept out of the sidebar but reached inside a shown menu (such as a product's
                // variants, opened from the product) still needs its permissions granted.
                ->whereHas('module', fn ($query) => $query
                    ->where('is_active', true)
                    ->where(fn ($query) => $query
                        ->where('show_in_sidebar', true)
                        ->orWhereHas('parent', fn ($parent) => $parent->where('is_active', true)->where('show_in_sidebar', true))))
                ->leftJoin('modules as permission_modules', 'permissions.module_id', '=', 'permission_modules.id')
                ->leftJoin('modules as parent_modules', 'permission_modules.parent_id', '=', 'parent_modules.id')
                ->select('permissions.*')
                ->orderByRaw('COALESCE(parent_modules.sort_order, permission_modules.sort_order)')
                ->orderByRaw('COALESCE(parent_modules.id, permission_modules.id)')
                ->orderBy('permission_modules.sort_order')
                ->orderBy('permissions.id')
                ->get()
        );
    }
}
