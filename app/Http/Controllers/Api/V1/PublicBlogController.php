<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\PublicBlogCommentRequest;
use App\Http\Resources\BlogPostResource;
use App\Http\Resources\BlogPostSummaryResource;
use App\Http\Resources\PublicBlogCommentResource;
use App\Models\BlogPost;
use App\Services\BlogService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class PublicBlogController extends Controller
{
    public function __construct(private readonly BlogService $blogs) {}

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate(['search' => ['nullable', 'string', 'max:255'], 'category' => ['nullable', 'string', 'max:120'], 'tag' => ['nullable', 'string', 'max:120'], 'featured' => ['nullable', 'boolean'], 'sort' => ['nullable', 'in:latest,popular'], 'per_page' => ['nullable', 'integer', 'min:1', 'max:50'], 'page' => ['nullable', 'integer', 'min:1']]);
        $p = $this->blogs->publicPosts($data);

        return ApiResponse::paginated($p, BlogPostSummaryResource::collection($p->items()));
    }

    public function meta(): JsonResponse
    {
        return ApiResponse::success($this->blogs->publicMeta());
    }

    public function feed(): Response
    {
        abort_unless($this->blogs->settings()['rss_enabled'], 404);

        return response()->view('blog.rss', ['channel' => $this->blogs->feedChannel(), 'posts' => $this->blogs->publicPosts(['per_page' => 20])])->header('Content-Type', 'application/rss+xml; charset=UTF-8');
    }

    public function show(string $slug): JsonResponse
    {
        $viewerKey = hash('sha256', request()->ip().'|'.request()->userAgent());

        return ApiResponse::success(new BlogPostResource($this->blogs->publicPost($slug, $viewerKey)));
    }

    public function related(Request $request, string $slug): JsonResponse
    {
        // Themes lay related posts out in rows of 3 or 4; three stays the default.
        $limit = min(8, max(1, $request->integer('limit', 3)));

        $post = BlogPost::query()
            ->with('tags:id')
            ->where('slug', $slug)
            ->where('status', 'published')
            ->where('published_at', '<=', now())
            ->firstOrFail();

        return ApiResponse::success(BlogPostSummaryResource::collection($this->blogs->relatedPosts($post, $limit)));
    }

    public function comments(string $slug): JsonResponse
    {
        $post = BlogPost::where('slug', $slug)->where('status', 'published')->where('published_at', '<=', now())->firstOrFail();

        return ApiResponse::success(['items' => PublicBlogCommentResource::collection($this->blogs->publicComments($post))]);
    }

    public function comment(PublicBlogCommentRequest $request, string $slug): JsonResponse
    {
        $post = BlogPost::where('slug', $slug)->where('status', 'published')->where('published_at', '<=', now())->firstOrFail();
        $user = $request->user('sanctum') ?? $request->user();
        $comment = $this->blogs->submitComment($post, $request->validated(), $user, $request->ip(), $request->userAgent());

        return ApiResponse::success(new PublicBlogCommentResource($comment), $comment->status === 'pending' ? 'Comment submitted for moderation.' : 'Comment published.', 201);
    }
}
