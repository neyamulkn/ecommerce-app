<?php

namespace Modules\SupportTickets\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\SupportTickets\Http\Requests\SupportTicketCategoryRequest;
use Modules\SupportTickets\Http\Resources\SupportTicketCategoryResource;
use Modules\SupportTickets\Models\SupportTicketCategory;

class SupportTicketCategoryController extends Controller
{
    public function index(): JsonResponse
    {
        $categories = SupportTicketCategory::query()->withCount('tickets')->orderBy('name')->get();

        return ApiResponse::success(SupportTicketCategoryResource::collection($categories));
    }

    public function store(SupportTicketCategoryRequest $request): JsonResponse
    {
        $category = SupportTicketCategory::create([
            ...$request->validated(),
            'sort_order' => 0,
            'status' => 'active',
            'created_by' => $request->user()->id,
        ]);

        return ApiResponse::success(new SupportTicketCategoryResource($category), 'Category created.', 201);
    }

    public function update(SupportTicketCategoryRequest $request, SupportTicketCategory $category): JsonResponse
    {
        $category->update($request->validated());

        return ApiResponse::success(new SupportTicketCategoryResource($category), 'Category updated.');
    }

    public function destroy(SupportTicketCategory $category): JsonResponse
    {
        $category->delete();

        return ApiResponse::success(null, 'Category deleted.');
    }

    public function updateStatus(SupportTicketCategory $category, string $status): JsonResponse
    {
        abort_unless(in_array($status, ['active', 'inactive'], true), 422, 'Invalid category status.');
        $category->update(['status' => $status]);

        return ApiResponse::success(new SupportTicketCategoryResource($category), 'Status updated.');
    }
}
