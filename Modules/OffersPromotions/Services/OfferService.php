<?php

namespace Modules\OffersPromotions\Services;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Modules\OffersPromotions\Models\Offer;

class OfferService
{
    public function __construct(
        private readonly OfferBenefitRegistry $benefits,
        private readonly OfferRuleWriter $rules,
    ) {}

    public function paginate(array $filters): LengthAwarePaginator
    {
        $query = Offer::query()->select([
            'id', 'name', 'slug', 'benefit_type', 'sale_mode', 'status', 'discount_type', 'discount_value', 'pricing_mode', 'participation_required',
            'fixed_offer_price', 'minimum_offer_price', 'maximum_offer_price', 'settings',
            'starts_at', 'ends_at', 'priority', 'allow_coupons',
            'seller_participation', 'product_scope', 'customer_scope', 'created_at',
        ])->addSelect([
            'product_count' => DB::table('offer_items')
                ->selectRaw('COUNT(DISTINCT product_id)')
                ->whereColumn('offer_items.offer_id', 'offers.id')
                ->where('status', 'approved'),
            'pending_product_count' => DB::table('offer_items')
                ->selectRaw('COUNT(DISTINCT product_id)')
                ->whereColumn('offer_items.offer_id', 'offers.id')
                ->where('status', 'pending'),
        ]);

        $query->when(filled($filters['search'] ?? null), function ($query) use ($filters): void {
            $search = trim((string) $filters['search']);
            $query->where(fn ($query) => $query
                ->where('name', 'like', $search.'%')
                ->orWhere('slug', 'like', Str::slug($search).'%'));
        });
        $query->when(filled($filters['benefit_type'] ?? null), fn ($query) => $query->where('benefit_type', $filters['benefit_type']));
        $query->when(filled($filters['sale_mode'] ?? null), fn ($query) => $query->where('sale_mode', $filters['sale_mode']));
        $status = $filters['status'] ?? null;
        if ($status === 'scheduled') {
            $query->where('status', 'active')->where('starts_at', '>', now());
        } elseif ($status === 'ended') {
            $query->where('status', 'active')->where('ends_at', '<=', now());
        } elseif ($status === 'active') {
            $query->where('status', 'active')
                ->where(fn ($query) => $query->whereNull('starts_at')->orWhere('starts_at', '<=', now()))
                ->where(fn ($query) => $query->whereNull('ends_at')->orWhere('ends_at', '>', now()));
        } elseif (filled($status)) {
            $query->where('status', $status);
        }

        return $query->orderBy('priority')->orderByDesc('id')->paginate(
            min(100, max(1, (int) ($filters['per_page'] ?? 15))),
        );
    }

    public function save(Offer $offer, array $data): Offer
    {
        return DB::transaction(function () use ($offer, $data): Offer {
            $previousProductRules = $offer->exists ? $this->productRuleSignature($offer) : null;
            $settings = $this->benefits->sanitizeSettings($data['benefit_type'], $data['settings']);
            $data['discount_value'] ??= 0;
            $data['minimum_purchase'] ??= 0;
            if ($data['pricing_mode'] === 'automatic' || $data['pricing_mode'] === 'discount_range') {
                $data['fixed_offer_price'] = null;
                $data['minimum_offer_price'] = null;
                $data['maximum_offer_price'] = null;
            } elseif ($data['pricing_mode'] === 'fixed_price') {
                $data['minimum_offer_price'] = null;
                $data['maximum_offer_price'] = null;
            } elseif ($data['pricing_mode'] === 'price_range') {
                $data['fixed_offer_price'] = null;
            }

            $eligibilityRules = $data['eligibility_rules'] ?? [];
            if ($data['customer_scope'] !== 'custom') {
                $eligibilityRules['customer'] = collect($eligibilityRules['customer'] ?? [])
                    ->only(['first_order'])->filter(fn ($value) => $value === true)->all();
            }
            $eligibilityRules = collect($eligibilityRules)
                ->filter(fn ($rules) => is_array($rules) && collect($rules)
                    ->filter(fn ($value) => is_bool($value) ? $value : filled($value))->isNotEmpty())
                ->all();

            $offer->fill([
                ...Arr::except($data, ['targets']),
                'settings' => array_filter($settings, fn ($value) => $value !== null && $value !== ''),
                'eligibility_rules' => $eligibilityRules,
            ]);
            $offer->save();
            $this->rules->sync($offer);
            $productTargetsChanged = $this->syncTargets($offer, $data['targets']);
            $needsProductReview = $offer->participation_required && $previousProductRules !== null
                && ($previousProductRules !== $this->productRuleSignature($offer)
                    || $productTargetsChanged);
            if ($needsProductReview) {
                $offer->items()->where('status', 'approved')->update([
                    'status' => 'pending',
                    'approved_by' => null,
                    'approved_at' => null,
                ]);
            }
            if ($offer->status === 'active' && $this->needsProductSetup($offer)) {
                $offer->update(['status' => 'paused']);
            }

            return $offer->refresh()->load('targets');
        });
    }

    public function updateStatus(Offer $offer, string $status): Offer
    {
        if ($status === 'active' && $this->needsProductSetup($offer)) {
            throw ValidationException::withMessages([
                'status' => 'Add and approve the required offer products before activating this offer.',
            ]);
        }
        $offer->update(['status' => $status]);

        return $offer->refresh();
    }

    private function syncTargets(Offer $offer, array $targets): bool
    {
        $groups = [
            ['product', 'product', $offer->product_scope === 'products' && ! $offer->participation_required ? ($targets['product_ids'] ?? []) : [], false],
            ['product', 'category', $offer->product_scope === 'categories' ? ($targets['category_ids'] ?? []) : [], false],
            ['product', 'collection', $offer->product_scope === 'collections' ? ($targets['collection_ids'] ?? []) : [], false],
            ['product', 'product', $offer->product_scope === 'all' ? ($targets['excluded_product_ids'] ?? []) : [], true],
            ['customer', 'customer', $offer->customer_scope === 'customers' ? ($targets['customer_ids'] ?? []) : [], false],
            ['customer', 'audience', $offer->customer_scope === 'audiences' ? ($targets['audience_ids'] ?? []) : [], false],
            ['seller', 'seller', data_get($offer->settings, 'seller_participation_mode') === 'selected'
                ? ($targets['seller_ids'] ?? []) : [], false],
        ];

        $rows = collect($groups)->flatMap(fn (array $group) => collect($group[2])
            ->map(fn ($id): array => [
                'scope' => $group[0],
                'target_type' => $group[1],
                'target_id' => (int) $id,
                'is_exclusion' => $group[3],
            ]))->unique(fn (array $row): string => implode(':', $row))->values()->all();

        $existing = $offer->wasRecentlyCreated
            ? collect()
            : $offer->targets()->get(['scope', 'target_type', 'target_id', 'is_exclusion']);
        $productChanged = false;
        $now = now();

        foreach (['product', 'customer', 'seller'] as $scope) {
            $desiredRows = collect($rows)->where('scope', $scope)->values();
            $desiredKeys = $desiredRows->map(fn (array $row): string => $this->targetKey($row))->sort()->values()->all();
            $existingKeys = $existing->where('scope', $scope)
                ->map(fn ($target): string => $this->targetKey($target->only([
                    'scope', 'target_type', 'target_id', 'is_exclusion',
                ])))
                ->sort()->values()->all();
            if ($desiredKeys === $existingKeys) {
                continue;
            }

            $offer->targets()->where('scope', $scope)->delete();
            foreach ($desiredRows->chunk(100) as $chunk) {
                DB::table('offer_targets')->insert($chunk->map(fn (array $row): array => [
                    ...$row,
                    'offer_id' => $offer->id,
                    'created_at' => $now,
                    'updated_at' => $now,
                ])->all());
            }
            if ($scope === 'product') {
                $productChanged = true;
            }
        }

        return $productChanged;
    }

    private function productRuleSignature(Offer $offer): array
    {
        $settings = $offer->settings ?? [];

        return [
            $offer->benefit_type,
            $offer->pricing_mode,
            $offer->participation_required,
            $offer->fixed_offer_price,
            $offer->minimum_offer_price,
            $offer->maximum_offer_price,
            $offer->product_scope,
            ...array_map(function (string $key) use ($settings): mixed {
                $value = $settings[$key] ?? null;

                return is_numeric($value) ? (float) $value : $value;
            }, [
                'minimum_discount_percent',
                'maximum_price_cap',
                'minimum_seller_discount_percent',
                'maximum_seller_discount_percent',
                'minimum_products',
                'maximum_products',
                'bundle_price',
                'buy_quantity',
                'reward_quantity',
                'reward_scope',
                'reward_product_ids',
                'reward_discount_type',
                'reward_discount_value',
                'repeat_reward',
                'max_reward_quantity',
                'gift_quantity',
                'shipping_benefit',
                'maximum_shipping_discount',
                'cashback_type',
                'cashback_value',
                'maximum_cashback',
                'seller_participation_mode',
                'submission_deadline',
            ]),
        ];
    }

    private function needsProductSetup(Offer $offer): bool
    {
        if (! $offer->participation_required || $offer->seller_participation) {
            return false;
        }

        $approved = $offer->items()->where('status', 'approved');
        $exactBundlePrice = $offer->benefit_type === 'bundle_price' && filled(data_get($offer->settings, 'bundle_price'));

        return $exactBundlePrice
            ? (clone $approved)->distinct()->count('product_id') !== (int) data_get($offer->settings, 'minimum_products')
            : ! $approved->exists();
    }

    private function targetKey(array $target): string
    {
        return implode(':', [
            $target['scope'],
            $target['target_type'],
            $target['target_id'],
            (int) $target['is_exclusion'],
        ]);
    }
}
