<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\BlogTaxonomyRequest;
use App\Http\Resources\BlogTaxonomyResource;
use App\Models\BlogCategory;
use App\Services\BlogService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BlogCategoryController extends Controller
{
    public function __construct(private readonly BlogService $blogs) {}

    public function index(Request $request): JsonResponse
    {
        $request->validate(['search' => ['nullable', 'string', 'max:255'], 'per_page' => ['nullable', 'integer', 'min:1', 'max:100']]);
        $p = $this->blogs->paginateTaxonomy('category', $request->only(['search', 'per_page']));

        return ApiResponse::paginated($p, BlogTaxonomyResource::collection($p->items()));
    }

    public function store(BlogTaxonomyRequest $request): JsonResponse
    {
        return ApiResponse::success(new BlogTaxonomyResource($this->blogs->saveTaxonomy('category', $request->validated())), 'Category created.', 201);
    }

    public function update(BlogTaxonomyRequest $request, BlogCategory $blogCategory): JsonResponse
    {
        return ApiResponse::success(new BlogTaxonomyResource($this->blogs->saveTaxonomy('category', $request->validated(), $blogCategory)), 'Category updated.');
    }

    public function destroy(BlogCategory $blogCategory): JsonResponse
    {
        $this->blogs->deleteTaxonomy($blogCategory);

        return ApiResponse::success(message: 'Category deleted.');
    }
}
