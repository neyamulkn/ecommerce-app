<?php

namespace Modules\Ecommerce\Services;

use App\Models\Category;
use App\Models\Customer;
use App\Models\CustomerAudience;
use Illuminate\Pagination\Cursor;
use Illuminate\Pagination\CursorPaginator;
use Modules\Ecommerce\Models\EcommerceCollection;
use Modules\Ecommerce\Models\EcommerceProduct;

class EcommerceTargetSearchService
{
    public function options(string $type, string $search, array $selectedIds = []): array
    {
        [$model, $label] = match ($type) {
            'products' => [EcommerceProduct::class, 'title'],
            'categories' => [Category::class, 'name'],
            'collections' => [EcommerceCollection::class, 'name'],
            'customers' => [Customer::class, 'name'],
            'audiences' => [CustomerAudience::class, 'name'],
        };

        $query = $model::query()->select('id', $label);
        $this->applyScope($query, $type);
        $query->when(filled($search), fn ($query) => $query->where($label, 'like', trim($search).'%'));

        $limit = match ($type) {
            'categories' => 250,
            'collections' => 100,
            default => 30,
        };
        $records = $query->orderBy($label)->limit($limit)->get();

        if ($selectedIds) {
            $selectedQuery = $model::query()
                ->select('id', $label)
                ->whereIn('id', array_slice($selectedIds, 0, 500));
            $this->applyScope($selectedQuery, $type);
            $records = $records->merge($selectedQuery->get())->unique('id');
        }

        return $records
            ->map(fn ($record): array => ['id' => $record->id, 'title' => $record->{$label}])
            ->values()
            ->all();
    }

    public function records(array $data): CursorPaginator
    {
        $type = $data['type'];
        $label = $type === 'products' ? 'title' : 'name';
        $query = $type === 'products'
            ? EcommerceProduct::query()
                ->select('id', 'title', 'sku', 'regular_price', 'sale_price')
                ->with(['categories:id,name'])
            : Customer::query()->select('id', 'name', 'email', 'phone', 'customer_code');

        $query->when(filled($data['search'] ?? null), function ($query) use ($data, $type, $label): void {
            $search = trim((string) $data['search']);
            $query->where(function ($query) use ($search, $type, $label): void {
                $query->where($label, 'like', $search.'%');
                if (ctype_digit($search)) {
                    $query->orWhereKey((int) $search);
                }
                if ($type === 'products') {
                    $query->orWhere('sku', $search);
                } else {
                    $query->orWhere('email', 'like', $search.'%')
                        ->orWhere('phone', 'like', $search.'%')
                        ->orWhere('customer_code', $search);
                }
            });
        });
        $query->when(
            $type === 'products' && filled($data['category_id'] ?? null),
            fn ($query) => $query->whereHas(
                'categories',
                fn ($query) => $query->whereKey((int) $data['category_id']),
            ),
        );
        if (! empty($data['selected_only'])) {
            $query->whereIn('id', $data['selected_ids'] ?? []);
        }

        $paginator = $query->orderBy('id')->cursorPaginate(
            perPage: 30,
            cursor: filled($data['cursor'] ?? null) ? Cursor::fromEncoded($data['cursor']) : null,
        );
        $paginator->getCollection()->transform(fn ($record): array => $type === 'products' ? [
            'id' => $record->id,
            'title' => $record->title,
            'sku' => $record->sku,
            'category_name' => $record->categories
                ->sortByDesc(fn (Category $category): bool => (bool) $category->pivot?->is_primary)
                ->first()?->name,
            'regular_price' => $record->regular_price,
            'sale_price' => $record->sale_price,
        ] : [
            'id' => $record->id,
            'title' => $record->name,
            'email' => $record->email,
            'phone' => $record->phone,
            'customer_code' => $record->customer_code,
        ]);

        return $paginator;
    }

    private function applyScope($query, string $type): void
    {
        if ($type === 'categories') {
            $query->where('module_key', 'ecommerce');
        }
        if ($type === 'audiences') {
            $query->where('is_active', true);
        }
    }
}
