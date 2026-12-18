<?php

namespace Addons\EcommerceB2BWholesale\Services;

use Addons\EcommerceB2BWholesale\Models\B2BCustomerGroup;
use Addons\EcommerceB2BWholesale\Models\B2BPricingRule;
use App\Models\Category;
use App\Models\User;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class B2BPricingRuleService
{
    public function __construct(private readonly B2BWholesaleSettingsService $settings) {}

    public function paginate(array $filters): LengthAwarePaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $perPage = min(max((int) ($filters['per_page'] ?? 15), 5), 100);

        return B2BPricingRule::query()
            ->with(['customerGroup:id,name', 'category:id,name'])
            ->when($search !== '', fn (Builder $query) => $query->where('name', 'like', "%{$search}%"))
            ->when(filled($filters['status'] ?? null), fn (Builder $query) => $query->where('status', $filters['status']))
            ->when(filled($filters['audience_type'] ?? null), fn (Builder $query) => $query->where('audience_type', $filters['audience_type']))
            ->when(filled($filters['customer_group_id'] ?? null), fn (Builder $query) => $query->where('customer_group_id', $filters['customer_group_id']))
            ->latest('updated_at')
            ->paginate($perPage)
            ->withQueryString();
    }

    public function options(): array
    {
        return [
            'groups' => B2BCustomerGroup::query()
                ->where('status', 'active')
                ->orderBy('sort_order')
                ->orderBy('name')
                ->get(['id', 'name']),
            'categories' => Category::query()
                ->with('parentTree:id,parent_id,name')
                ->where('module_key', 'ecommerce')
                ->where('status', true)
                ->orderBy('sort_order')
                ->orderBy('name')
                ->get(['id', 'parent_id', 'name'])
                ->map(fn (Category $category) => [
                    'id' => $category->id,
                    'name' => $category->name,
                    'path' => $this->categoryPath($category),
                ]),
        ];
    }

    public function hasApplicableRule(?int $categoryId): bool
    {
        if (! $this->settings->value('pricing.bulk_rules_enabled', true)) {
            return false;
        }

        $categoryIds = $categoryId ? $this->categoryAndAncestorIds($categoryId) : [];

        return B2BPricingRule::query()
            ->where('status', 'active')
            ->where(function (Builder $query) use ($categoryIds): void {
                $query->where('scope_type', 'all_products');

                if ($categoryIds !== []) {
                    $query->orWhere(function (Builder $categoryQuery) use ($categoryIds): void {
                        $categoryQuery->where('scope_type', 'category')
                            ->whereIn('category_id', $categoryIds);
                    });
                }
            })
            ->exists();
    }

    public function create(array $data, ?User $actor): B2BPricingRule
    {
        $this->ensureBulkRulesEnabled();

        return DB::transaction(function () use ($data, $actor): B2BPricingRule {
            $this->ensureNoActiveConflict($data);
            $rule = B2BPricingRule::query()->create([
                ...$this->normalize($data),
                'created_by' => $actor?->id,
                'updated_by' => $actor?->id,
            ]);

            return $this->load($rule);
        });
    }

    public function update(B2BPricingRule $rule, array $data, ?User $actor): B2BPricingRule
    {
        $this->ensureBulkRulesEnabled();

        return DB::transaction(function () use ($rule, $data, $actor): B2BPricingRule {
            $this->ensureNoActiveConflict($data, $rule);
            $rule->update([
                ...$this->normalize($data),
                'updated_by' => $actor?->id,
            ]);

            return $this->load($rule->refresh());
        });
    }

    public function delete(B2BPricingRule $rule): void
    {
        $rule->delete();
    }

    public function load(B2BPricingRule $rule): B2BPricingRule
    {
        return $rule->load(['customerGroup:id,name', 'category:id,name']);
    }

    private function normalize(array $data): array
    {
        return [
            'name' => trim($data['name']),
            'audience_type' => $data['audience_type'],
            'customer_group_id' => $data['audience_type'] === 'customer_group'
                ? $data['customer_group_id']
                : null,
            'scope_type' => $data['scope_type'],
            'category_id' => $data['scope_type'] === 'category' ? $data['category_id'] : null,
            'adjustment_type' => $data['adjustment_type'],
            'tiers' => collect($data['tiers'])
                ->map(fn (array $tier) => [
                    'minimum_quantity' => (int) $tier['minimum_quantity'],
                    'adjustment_value' => round((float) $tier['adjustment_value'], 2),
                ])
                ->sortBy('minimum_quantity')
                ->values()
                ->all(),
            'status' => $data['status'],
        ];
    }

    private function ensureBulkRulesEnabled(): void
    {
        if (! $this->settings->value('pricing.bulk_rules_enabled', true)) {
            throw ValidationException::withMessages([
                'pricing' => 'Bulk pricing rules are disabled in B2B & Wholesale settings.',
            ]);
        }
    }

    private function ensureNoActiveConflict(array $data, ?B2BPricingRule $current = null): void
    {
        if ($data['status'] !== 'active') {
            return;
        }

        $groupId = $data['audience_type'] === 'customer_group'
            ? (int) $data['customer_group_id']
            : null;
        $categoryId = $data['scope_type'] === 'category' ? (int) $data['category_id'] : null;

        $conflict = B2BPricingRule::query()
            ->where('status', 'active')
            ->where('audience_type', $data['audience_type'])
            ->when($groupId, fn (Builder $query) => $query->where('customer_group_id', $groupId), fn (Builder $query) => $query->whereNull('customer_group_id'))
            ->where('scope_type', $data['scope_type'])
            ->when($categoryId, fn (Builder $query) => $query->where('category_id', $categoryId), fn (Builder $query) => $query->whereNull('category_id'))
            ->when($current, fn (Builder $query) => $query->whereKeyNot($current->getKey()))
            ->exists();

        if ($conflict) {
            throw ValidationException::withMessages([
                'scope_type' => 'An active rule already exists for this customer audience and product scope.',
            ]);
        }
    }

    private function categoryPath(Category $category): string
    {
        $names = [];
        $parent = $category->parentTree;

        while ($parent) {
            $names[] = $parent->name;
            $parent = $parent->parentTree;
        }

        return implode(' / ', $names);
    }

    private function categoryAndAncestorIds(int $categoryId): array
    {
        $category = Category::query()
            ->with('parentTree:id,parent_id')
            ->where('module_key', 'ecommerce')
            ->where('status', true)
            ->find($categoryId);

        if (! $category) {
            return [];
        }

        $ids = [$category->id];
        $parent = $category->parentTree;

        while ($parent) {
            $ids[] = $parent->id;
            $parent = $parent->parentTree;
        }

        return $ids;
    }
}
