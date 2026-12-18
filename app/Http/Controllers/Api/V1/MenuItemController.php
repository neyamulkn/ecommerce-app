<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UpdateMenuItemsRequest;
use App\Models\Menu;
use App\Models\MenuItem;
use App\Services\MenuService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class MenuItemController extends Controller
{
    public function getItems(Request $request, $menu_id)
    {
        $items = MenuItem::where('menu_id', $menu_id)->orderBy('sort_order', 'asc')->get();

        return response()->json($items);
    }

    public function store(Request $request, $menu_id)
    {
        $request->validate([
            'menuItems.*.title' => 'required|string|max:255',
            'menuItems.*.type' => 'required',
        ]);

        $ids = [];

        foreach ($request->menuItems as $item) {
            if ($item['type'] === 'pages') {
                $url = $item['slug'];
            } elseif ($item['type'] === 'category') {
                $url = '/category/'.$item['slug'];
            } else {
                $url = $item['url'] ?? '#';
            }

            $item = MenuItem::create([
                'menu_id' => $menu_id,
                'title' => $item['title'],
                'type' => $item['type'],
                'sort_order' => $item['sort_order'],
                'url' => $url,
            ]);

            $ids[] = $item->id;
        }

        $items = MenuItem::whereIn('id', $ids)->get();

        return response()->json([
            'status' => true,
            'data' => $items,
            'message' => 'Menu item added successfully',
        ], 200);
    }

    public function update(Request $request, $id)
    {
        $request->validate([
            'title' => 'required',
            'mega_column' => 'required_if:mega,true',
        ]);

        $item = MenuItem::query()->findOrFail($id);
        $item->update([
            'title' => $request['title'],
            'url' => $request['url'],
            'image_url' => $request['image_url'],
            'target' => $request->boolean('target') ? '_blank' : null,
            'mega' => $request['mega'] ?? null,
            'mega_column' => $request->boolean('mega') ? $request['mega_column'] : null,
        ]);

        return response()->json([
            'status' => true,
            'message' => 'Menu item update success.',
        ], 200);
    }

    public function allItemsUpdate(UpdateMenuItemsRequest $request, Menu $menu, MenuService $menus)
    {
        $menu = $menus->updateItems($menu, $request->validated('menuItems'));

        return response()->json([
            'status' => true,
            'data' => $menu,
            'message' => 'Menu updated successfully.',
        ], 200);
    }

    /**
     * Remove the specified resource from storage.
     */
    public function delete($id)
    {
        $item = MenuItem::find($id);
        if ($item) {
            $item->delete();

            return response()->json(['status' => true, 'message' => 'Item delete success.']);
        }

        return response()->json(['status' => false, 'message' => 'Item delete failed.']);
    }

    public function upload(Request $request)
    {
        $request->validate([
            'image' => 'required|image|mimes:jpeg,png,jpg,gif|max:2048',
        ]);

        if ($request->hasFile('image')) {
            $path = $request->file('image')->store('menu-images', 'public');

            return response()->json([
                'url' => Storage::url($path),
            ]);
        }

        return response()->json(['error' => 'Upload failed'], 400);
    }
}
