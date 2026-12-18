<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\SaveMenuRequest;
use App\Models\Category;
use App\Models\Menu;
use App\Models\Page;
use App\Services\MenuService;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Storage;

class MenuController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index()
    {
        //
    }

    public function getMenu(MenuService $menuService)
    {
        $menus = Menu::orderBy('sort_order')->get();

        $pages = Page::where('status', 1)->selectRaw('id, name as title, slug')->get();
        $categories = Category::selectRaw('id, name as title, slug')->get();
        $customFields = [
            ['name' => 'title', 'label' => 'Menu Name', 'type' => 'text', 'placeholder' => 'Enter Link Text*', 'required' => true],
            ['name' => 'url', 'label' => 'URL', 'type' => 'text', 'placeholder' => 'URL (https://...)'],
        ];

        $menuItemTypes = [
            ['title' => 'Categories', 'type' => 'category', 'items' => $categories],
            ['title' => 'Pages', 'type' => 'pages', 'items' => $pages],
            ['title' => 'Custom Links', 'type' => 'custom', 'items' => $customFields],
        ];

        $output = [
            'menus' => $menus,
            'menuItemTypes' => $menuItemTypes,
            'menuLocations' => $menuService->locationOptions(),
        ];

        return response()->json($output);
    }

    public function options()
    {
        $menus = Menu::query()
            ->select('id', 'title', 'sort_order')
            ->orderBy('sort_order')
            ->get();

        return response()->json([
            'success' => true,
            'data' => $menus,
        ]);
    }

    public function getMenuByLocation(Request $request, string $location, MenuService $menus): JsonResponse
    {
        $payload = $menus->publicByLocation($location);

        if (! $payload) {
            return response()->json([
                'status' => false,
                'message' => 'Menu not found for the requested location.',
                'location' => $location,
                'menu' => null,
                'items' => [],
            ], 404);
        }

        $response = response()->json($payload)
            ->setEtag(hash('sha256', (string) ($payload['version'] ?? '1')))
            ->header('Cache-Control', 'public, no-cache, must-revalidate');
        $response->isNotModified($request);

        return $response;
    }

    public function getMenuById(Menu $menu, MenuService $menus)
    {
        return response()->json($menus->publicPayload($menu));
    }

    /**
     * Show the form for creating a new resource.
     */
    public function create(SaveMenuRequest $request, MenuService $menus)
    {
        $menu = $menus->create($request->validated());

        return response()->json([
            'status' => true,
            'data' => $menu,
            'message' => 'Menu created successfully',
        ], 200);
    }

    public function update(SaveMenuRequest $request, Menu $menu, MenuService $menus)
    {
        $menu = $menus->updateDetails($menu, $request->validated());

        return response()->json([
            'status' => true,
            'data' => $menu,
            'message' => 'Menu updated successfully.',
        ]);
    }

    public function delete($id)
    {
        $item = Menu::find($id);
        if ($item) {
            $item->delete();

            return response()->json(['status' => true, 'message' => 'Menu delete success.']);
        }

        return response()->json(['status' => false, 'message' => 'Menu delete failed.']);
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
