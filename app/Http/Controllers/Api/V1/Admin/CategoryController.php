<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\CategoryRequest;
use App\Http\Resources\Admin\CategoryResource;
use App\Models\Category;
use App\Services\CategoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CategoryController extends Controller
{
    public function __construct(private readonly CategoryService $service)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $categories = $this->service->paginate($request->all());

        return response()->json([
            'success' => true,
            'message' => 'Categories loaded successfully.',
            'data' => CategoryResource::collection($categories->items()),
            'meta' => [
                'current_page' => $categories->currentPage(),
                'last_page' => $categories->lastPage(),
                'per_page' => $categories->perPage(),
                'total' => $categories->total(),
                'from' => $categories->firstItem(),
                'to' => $categories->lastItem(),
            ],
        ]);
    }

    public function options(Request $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Category options loaded successfully.',
            'data' => [
                'categories' => CategoryResource::collection($this->service->options($request->all())),
            ],
        ]);
    }

    public function store(CategoryRequest $request): JsonResponse
    {
        $data = $request->validated();

        $this->authorizeSharedModuleAction($request, 'categories', 'add', $data['module_key']);

        $category = $this->service->create($data);

        return response()->json([
            'success' => true,
            'message' => 'Category created successfully.',
            'data' => new CategoryResource($category),
        ], 201);
    }

    public function show(Category $category): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Category loaded successfully.',
            'data' => new CategoryResource($category->load('parent')->loadCount(['children'])),
        ]);
    }

    public function update(CategoryRequest $request, Category $category): JsonResponse
    {
        $data = $request->validated();

        $this->authorizeSharedModuleAction($request, 'categories', 'edit', $data['module_key'] ?? $category->module_key);

        $category = $this->service->update($category, $data);

        return response()->json([
            'success' => true,
            'message' => 'Category updated successfully.',
            'data' => new CategoryResource($category),
        ]);
    }

    public function destroy(Category $category): JsonResponse
    {
        $this->authorizeSharedModuleAction(request(), 'categories', 'delete', $category->module_key);

        $this->service->delete($category);

        return response()->json([
            'success' => true,
            'message' => 'Category deleted successfully.',
            'data' => null,
        ]);
    }

    private function authorizeSharedModuleAction(Request $request, string $scope, string $action, string $moduleKey): void
    {
        $user = $request->user();
        $moduleSlug = $this->normalizeModuleSlug($moduleKey);

        abort_unless(
            $user && (
                $user->hasPermission("{$scope}-{$action}")
                || $user->hasPermission("{$moduleSlug}-{$scope}-{$action}")
            ),
            403
        );
    }

    private function normalizeModuleSlug(string $moduleKey): string
    {
        return str_replace('_', '-', trim($moduleKey));
    }
}
