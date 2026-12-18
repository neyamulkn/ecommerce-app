<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ShortLinks\StoreShortLinkRequest;
use App\Http\Requests\Admin\ShortLinks\ShortLinkBulkActionRequest;
use App\Http\Requests\Admin\ShortLinks\UpdateShortLinkStatusRequest;
use App\Http\Resources\ShortLinkResource;
use App\Models\ShortLink;
use App\Services\ShortLinks\ShortLinkService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ShortLinkController extends Controller
{
    public function __construct(private readonly ShortLinkService $shortLinks) {}

    public function index(Request $request): JsonResponse
    {
        $items = $this->shortLinks->paginateManual($request->query());

        return ApiResponse::paginated($items, ShortLinkResource::collection($items->items()));
    }

    public function store(StoreShortLinkRequest $request): JsonResponse
    {
        $shortLink = $this->shortLinks->createManual($request->validated(), $request->user()->id);

        return ApiResponse::success(new ShortLinkResource($shortLink), 'Short link created.', 201);
    }

    public function updateStatus(UpdateShortLinkStatusRequest $request, ShortLink $shortLink): JsonResponse
    {
        return ApiResponse::success(
            new ShortLinkResource($this->shortLinks->setActive($shortLink, $request->boolean('is_active'))),
            $request->boolean('is_active') ? 'Short link enabled.' : 'Short link disabled.',
        );
    }

    public function destroy(ShortLink $shortLink): JsonResponse
    {
        $this->shortLinks->deleteManual($shortLink);

        return ApiResponse::success(message: 'Short link deleted.');
    }

    public function bulkAction(ShortLinkBulkActionRequest $request): JsonResponse
    {
        $payload = $request->validated();
        $permission = $payload['action'] === 'delete'
            ? 'short-links-delete'
            : 'short-links-edit';

        abort_unless(
            $request->user()?->isSuperAdmin() || $request->user()?->hasPermission($permission),
            403,
            'You are not allowed to perform this bulk action.'
        );

        $result = $this->shortLinks->bulkManualAction($payload);

        return ApiResponse::success(
            $result,
            "{$result['processed_count']} short links updated; {$result['skipped_count']} skipped."
        );
    }
}
