<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ExpenseCategoryBulkActionRequest;
use App\Http\Requests\Admin\StoreExpenseCategoryRequest;
use App\Models\ExpenseCategory;
use App\Services\Expense\ExpenseCategoryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class ExpenseCategoryController extends Controller
{
    public function bulkAction(ExpenseCategoryBulkActionRequest $request, ExpenseCategoryService $service): JsonResponse
    {
        $result = $service->bulkAction($request->validated());
        $verb = $result['action'] === 'delete' ? 'deleted' : 'updated';
        $message = "{$result['processed_count']} expense categories {$verb}.";

        if ($result['skipped_count'] > 0) {
            $message .= " {$result['skipped_count']} unavailable categories skipped.";
        }

        return response()->json(['success' => true, 'message' => $message, 'data' => $result]);
    }

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate(['search' => ['nullable', 'string', 'max:100'], 'status' => ['nullable', 'in:active,inactive'], 'per_page' => ['nullable', 'integer', 'min:1', 'max:100']]);
        $rows = ExpenseCategory::query()->where('is_other', false)->withCount('items')->when($filters['search'] ?? null, fn ($query, string $search) => $query->where('name', 'like', "%{$search}%"))
            ->when($filters['status'] ?? null, fn ($query, string $status) => $query->where('is_active', $status === 'active'))->orderBy('name')->paginate((int) ($filters['per_page'] ?? 20));
        return response()->json(['success' => true, 'message' => 'Expense categories loaded successfully.', 'data' => $rows->items(), 'meta' => ['current_page' => $rows->currentPage(), 'last_page' => $rows->lastPage(), 'total' => $rows->total()]]);
    }

    public function store(StoreExpenseCategoryRequest $request): JsonResponse
    {
        $data = $request->validated();
        $category = ExpenseCategory::query()->create([...$data, 'slug' => $data['slug'] ?? Str::slug($data['name']), 'created_by' => $request->user()?->id]);
        return response()->json(['success' => true, 'message' => 'Expense category created successfully.', 'data' => $category], 201);
    }

    public function update(StoreExpenseCategoryRequest $request, ExpenseCategory $expenseCategory): JsonResponse
    {
        $data = $request->validated();
        $expenseCategory->update([...$data, 'slug' => $data['slug'] ?? $expenseCategory->slug]);
        return response()->json(['success' => true, 'message' => 'Expense category updated successfully.', 'data' => $expenseCategory->refresh()]);
    }

    public function destroy(ExpenseCategory $expenseCategory, ExpenseCategoryService $service): JsonResponse
    {
        $service->delete($expenseCategory);
        return response()->json(['success' => true, 'message' => 'Expense category deleted successfully.']);
    }
}
