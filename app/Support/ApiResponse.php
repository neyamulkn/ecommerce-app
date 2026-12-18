<?php

namespace App\Support;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Pagination\CursorPaginator as LaravelCursorPaginator;

class ApiResponse
{
    public static function success(mixed $data = null, ?string $message = null, int $status = 200): JsonResponse
    {
        return response()->json(array_filter([
            'success' => true,
            'message' => $message,
            'data' => $data,
        ], fn ($value) => $value !== null), $status);
    }

    public static function error(string $message, int $status = 400, mixed $errors = null): JsonResponse
    {
        return response()->json(array_filter([
            'success' => false,
            'message' => $message,
            'errors' => $errors,
        ], fn ($value) => $value !== null), $status);
    }

    public static function paginated(mixed $paginator, AnonymousResourceCollection|array $items, ?string $message = null, int $status = 200): JsonResponse
    {
        return self::success([
            'items' => $items,
            'meta' => self::paginationMeta($paginator),
        ], $message, $status);
    }

    public static function paginationMeta(mixed $paginator): array
    {
        return [
            'pagination_type' => $paginator instanceof LaravelCursorPaginator ? 'cursor' : 'offset',
            'next_cursor' => $paginator instanceof LaravelCursorPaginator
                ? optional($paginator->nextCursor())->encode()
                : null,
            'previous_cursor' => $paginator instanceof LaravelCursorPaginator
                ? optional($paginator->previousCursor())->encode()
                : null,
            'current_page' => method_exists($paginator, 'currentPage')
                ? $paginator->currentPage()
                : null,
            'last_page' => method_exists($paginator, 'lastPage')
                ? $paginator->lastPage()
                : null,
            'per_page' => method_exists($paginator, 'perPage')
                ? $paginator->perPage()
                : null,
            'total' => method_exists($paginator, 'total')
                ? $paginator->total()
                : null,
            'from' => method_exists($paginator, 'firstItem')
                ? $paginator->firstItem()
                : null,
            'to' => method_exists($paginator, 'lastItem')
                ? $paginator->lastItem()
                : null,
            'has_more' => method_exists($paginator, 'hasMorePages')
                ? $paginator->hasMorePages()
                : false,
        ];
    }
}
