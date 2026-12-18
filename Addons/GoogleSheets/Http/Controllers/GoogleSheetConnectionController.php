<?php

namespace Addons\GoogleSheets\Http\Controllers;

use Addons\GoogleSheets\Http\Requests\ListGoogleSheetConnectionRequest;
use Addons\GoogleSheets\Http\Requests\SaveGoogleSheetConnectionRequest;
use Addons\GoogleSheets\Http\Resources\GoogleSheetConnectionResource;
use Addons\GoogleSheets\Models\GoogleSheetConnection;
use Addons\GoogleSheets\Services\GoogleSheetConnectionService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GoogleSheetConnectionController extends Controller
{
    public function __construct(private readonly GoogleSheetConnectionService $connections) {}

    public function meta(): JsonResponse
    {
        return ApiResponse::success($this->connections->meta());
    }

    public function index(ListGoogleSheetConnectionRequest $request): JsonResponse
    {
        $page = $this->connections->paginate($request->validated());

        return response()->json([
            'success' => true,
            'data' => GoogleSheetConnectionResource::collection($page->items()),
            'meta' => [
                'pagination_type' => 'cursor',
                'next_cursor' => $page->nextCursor()?->encode(),
                'previous_cursor' => $page->previousCursor()?->encode(),
                'has_more' => $page->hasMorePages(),
                'per_page' => $page->perPage(),
            ],
        ]);
    }

    public function show(GoogleSheetConnection $connection): JsonResponse
    {
        return ApiResponse::success(new GoogleSheetConnectionResource($connection->load('assignee:id,name,email')));
    }

    public function store(SaveGoogleSheetConnectionRequest $request): JsonResponse
    {
        $connection = $this->connections->create($request->validated(), $request->user()?->id);

        return ApiResponse::success(new GoogleSheetConnectionResource($connection), 'Google Sheet connection created.', 201);
    }

    public function update(SaveGoogleSheetConnectionRequest $request, GoogleSheetConnection $connection): JsonResponse
    {
        $connection = $this->connections->update($connection, $request->validated(), $request->user()?->id);

        return ApiResponse::success(new GoogleSheetConnectionResource($connection), 'Google Sheet connection updated.');
    }

    public function destroy(GoogleSheetConnection $connection): JsonResponse
    {
        $connection->delete();

        return ApiResponse::success(null, 'Google Sheet connection deleted.');
    }

    public function setup(GoogleSheetConnection $connection): JsonResponse
    {
        return ApiResponse::success($this->connections->setup($connection));
    }

    public function regenerateSecret(Request $request, GoogleSheetConnection $connection): JsonResponse
    {
        $connection = $this->connections->regenerateSecret($connection, $request->user()?->id);

        return ApiResponse::success(
            $this->connections->setup($connection),
            'Secret regenerated. Update the Apps Script with the new code.',
        );
    }
}
