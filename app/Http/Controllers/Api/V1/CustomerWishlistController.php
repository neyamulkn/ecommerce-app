<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\WishlistItemRequest;
use App\Http\Requests\WishlistSyncRequest;
use App\Services\WishlistService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CustomerWishlistController extends Controller
{
    public function __construct(private readonly WishlistService $wishlist) {}

    /** The saved keys (for the hearts) and, with `?details=1`, the cards for the wishlist page. */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        return ApiResponse::success([
            'keys' => $this->wishlist->keys($user),
            'items' => $request->boolean('details') ? $this->wishlist->items($user) : [],
        ]);
    }

    public function store(WishlistItemRequest $request): JsonResponse
    {
        $this->wishlist->add($request->user(), $request->string('type')->toString(), $request->integer('id'));

        return ApiResponse::success(['keys' => $this->wishlist->keys($request->user())], 'Saved to your wishlist.', 201);
    }

    public function destroy(Request $request, string $type, int $id): JsonResponse
    {
        $this->wishlist->remove($request->user(), $type, $id);

        return ApiResponse::success(['keys' => $this->wishlist->keys($request->user())], 'Removed from your wishlist.');
    }

    public function sync(WishlistSyncRequest $request): JsonResponse
    {
        $this->wishlist->merge($request->user(), $request->validated('items'));

        return ApiResponse::success(['keys' => $this->wishlist->keys($request->user())]);
    }
}
