<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\BlogCommentBulkActionRequest;
use App\Http\Requests\BlogCommentIndexRequest;
use App\Http\Requests\BlogCommentModerateRequest;
use App\Http\Resources\BlogCommentResource;
use App\Models\BlogComment;
use App\Services\BlogService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class BlogCommentController extends Controller
{
    public function __construct(private readonly BlogService $blogs) {}

    public function index(BlogCommentIndexRequest $request): JsonResponse
    {
        $p = $this->blogs->paginateComments($request->validated());

        return ApiResponse::paginated($p, BlogCommentResource::collection($p->items()));
    }

    public function stats(): JsonResponse
    {
        return ApiResponse::success($this->blogs->commentStats());
    }

    public function moderate(BlogCommentModerateRequest $request, BlogComment $blogComment): JsonResponse
    {
        return ApiResponse::success(new BlogCommentResource($this->blogs->moderateComment($blogComment, $request->validated('status'), $request->user())), 'Comment moderated.');
    }

    public function destroy(BlogComment $blogComment): JsonResponse
    {
        $this->blogs->deleteComment($blogComment);

        return ApiResponse::success(message: 'Comment deleted.');
    }

    public function bulkAction(BlogCommentBulkActionRequest $request): JsonResponse
    {
        $payload = $request->validated();
        $permission = $payload['action'] === 'delete'
            ? 'blog-comments-delete'
            : 'blog-comments-moderate';

        abort_unless(
            $request->user()?->isSuperAdmin() || $request->user()?->hasPermission($permission),
            403,
            'You are not allowed to perform this bulk action.'
        );

        $result = $this->blogs->bulkCommentAction($payload, $request->user());

        return ApiResponse::success(
            $result,
            "{$result['processed_count']} comments updated; {$result['skipped_count']} skipped."
        );
    }
}
