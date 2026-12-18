<?php

namespace App\Services\Expense;

use App\Models\ExpenseCategory;
use Illuminate\Support\Facades\DB;

class ExpenseCategoryService
{
    public function delete(ExpenseCategory $category): void
    {
        DB::transaction(function () use ($category): void {
            $category = ExpenseCategory::query()->lockForUpdate()->findOrFail($category->id);
            $category->items()->update(['category_id' => null]);
            $category->delete();
        });
    }

    public function bulkAction(array $payload): array
    {
        return DB::transaction(function () use ($payload): array {
            $ids = array_values(array_unique($payload['selection']['ids']));
            $categories = ExpenseCategory::query()
                ->where('is_other', false)
                ->whereKey($ids)
                ->orderBy('id')
                ->lockForUpdate()
                ->get();
            $processed = 0;

            foreach ($categories as $category) {
                if ($payload['action'] === 'delete') {
                    $category->items()->update(['category_id' => null]);
                    $category->delete();
                } else {
                    $category->update(['is_active' => $payload['values']['status'] === 'active']);
                }

                $processed++;
            }

            return [
                'action' => $payload['action'],
                'requested_count' => count($ids),
                'processed_count' => $processed,
                'skipped_count' => count($ids) - $processed,
            ];
        });
    }
}
