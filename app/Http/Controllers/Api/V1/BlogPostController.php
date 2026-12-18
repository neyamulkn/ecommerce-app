<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\BlogPostBulkActionRequest;
use App\Http\Requests\BlogPostIndexRequest;
use App\Http\Requests\BlogPostRequest;
use App\Http\Resources\BlogPostResource;
use App\Http\Resources\BlogPostSummaryResource;
use App\Models\BlogPost;
use App\Services\BlogService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class BlogPostController extends Controller
{
    public function __construct(private readonly BlogService $blogs) {}

    public function index(BlogPostIndexRequest $request): JsonResponse
    {
        $p = $this->blogs->paginatePosts($request->validated());

        return ApiResponse::paginated($p, BlogPostSummaryResource::collection($p->items()), 'Blog posts retrieved successfully.');
    }

    public function stats(): JsonResponse
    {
        return ApiResponse::success($this->blogs->stats());
    }

    public function options(): JsonResponse
    {
        return ApiResponse::success($this->blogs->options());
    }

    public function store(BlogPostRequest $request): JsonResponse
    {
        return ApiResponse::success(new BlogPostResource($this->blogs->createPost($request->validated(), $request->user())), 'Blog post created successfully.', 201);
    }

    public function show(BlogPost $blogPost): JsonResponse
    {
        return ApiResponse::success(new BlogPostResource($this->blogs->loadPost($blogPost)));
    }

    public function update(BlogPostRequest $request, BlogPost $blogPost): JsonResponse
    {
        return ApiResponse::success(new BlogPostResource($this->blogs->updatePost($blogPost, $request->validated())), 'Blog post updated successfully.');
    }

    public function destroy(BlogPost $blogPost): JsonResponse
    {
        $this->blogs->deletePost($blogPost);

        return ApiResponse::success(message: 'Blog post moved to trash.');
    }

    public function restore(int $id): JsonResponse
    {
        $post = BlogPost::onlyTrashed()->findOrFail($id);

        return ApiResponse::success(new BlogPostResource($this->blogs->restorePost($post)), 'Blog post restored.');
    }

    public function forceDestroy(int $id): JsonResponse
    {
        $post = BlogPost::onlyTrashed()->findOrFail($id);
        $this->blogs->forceDeletePost($post);

        return ApiResponse::success(message: 'Blog post permanently deleted.');
    }

    public function authors(): JsonResponse
    {
        return ApiResponse::success(['items' => $this->blogs->authors()]);
    }

    public function bulkAction(BlogPostBulkActionRequest $request): JsonResponse
    {
        $payload = $request->validated();
        $permission = $payload['action'] === 'archive'
            ? 'blog-posts-edit'
            : 'blog-posts-delete';

        abort_unless(
            $request->user()?->isSuperAdmin() || $request->user()?->hasPermission($permission),
            403,
            'You are not allowed to perform this bulk action.'
        );

        $result = $this->blogs->bulkPostAction($payload);

        return ApiResponse::success(
            $result,
            "{$result['processed_count']} posts updated; {$result['skipped_count']} skipped."
        );
    }
}
