<?php

namespace App\Services;

use App\Models\User;
use App\Models\Wishlist;
use App\Support\ModuleStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\Ecommerce\Models\EcommerceProduct;

/**
 * The customer's wishlist. Each type maps to a module's model; a type is offered only while its module is installed and
 * enabled, and only published, publicly visible items can be saved or listed.
 */
class WishlistService
{
    /** Most items a customer can keep, and most a guest list can bring in at sign-in. */
    public const LIMIT = 200;

    /** type => [model class, module slug, public path prefix] */
    private const TYPES = [
        'product' => [EcommerceProduct::class, 'ecommerce', '/products/'],
    ];

    public function __construct(private readonly CurrencyService $currencies) {}

    /** @return list<string> */
    public function availableTypes(): array
    {
        return array_keys(array_filter(
            self::TYPES,
            fn (array $type): bool => class_exists($type[0]) && ModuleStatus::enabled($type[1]),
        ));
    }

    /** Saved keys such as "product:3", newest first, for marking hearts. */
    public function keys(User $user): array
    {
        return $this->rows($user)->map(fn (Wishlist $row): string => "{$row->item_type}:{$row->item_id}")->values()->all();
    }

    /** Saved items with what a card needs; items no longer published are left out. */
    public function items(User $user): array
    {
        $rows = $this->rows($user);
        $models = [];

        foreach ($rows->groupBy('item_type') as $type => $group) {
            $models[$type] = $this->published($type)
                ->with('thumbnailMedia')
                ->whereIn('id', $group->pluck('item_id'))
                ->get()
                ->keyBy('id');
        }

        return $rows
            ->map(fn (Wishlist $row): ?array => isset($models[$row->item_type][$row->item_id])
                ? $this->card($row, $models[$row->item_type][$row->item_id])
                : null)
            ->filter()
            ->values()
            ->all();
    }

    public function add(User $user, string $type, int $id): void
    {
        abort_unless($this->exists($type, $id), 422, 'This item cannot be saved.');
        abort_if($this->rows($user)->count() >= self::LIMIT, 422, 'Your wishlist is full. Remove an item to save a new one.');

        Wishlist::query()->firstOrCreate(['user_id' => $user->id, 'item_type' => $type, 'item_id' => $id]);
    }

    public function remove(User $user, string $type, int $id): void
    {
        Wishlist::query()->where(['user_id' => $user->id, 'item_type' => $type, 'item_id' => $id])->delete();
    }

    /**
     * Brings in the items a guest saved on this device before signing in. Unknown, unpublished and duplicate items are
     * skipped, and the list never grows past LIMIT.
     *
     * @param  list<array{type: string, id: int}>  $items
     */
    public function merge(User $user, array $items): void
    {
        DB::transaction(function () use ($user, $items): void {
            $room = self::LIMIT - $this->rows($user)->count();

            foreach (collect($items)->groupBy('type') as $type => $group) {
                if ($room <= 0 || ! in_array($type, $this->availableTypes(), true)) {
                    continue;
                }

                $ids = $this->published($type)->whereIn('id', $group->pluck('id')->map(fn ($id): int => (int) $id))->pluck('id');

                foreach ($ids->take($room) as $id) {
                    $room -= Wishlist::query()->firstOrCreate(['user_id' => $user->id, 'item_type' => $type, 'item_id' => $id])->wasRecentlyCreated ? 1 : 0;
                }
            }
        });
    }

    /** @return Collection<int, Wishlist> */
    private function rows(User $user): Collection
    {
        return Wishlist::query()
            ->where('user_id', $user->id)
            ->whereIn('item_type', $this->availableTypes())
            ->latest('id')
            ->get();
    }

    private function exists(string $type, int $id): bool
    {
        return in_array($type, $this->availableTypes(), true) && $this->published($type)->whereKey($id)->exists();
    }

    private function published(string $type)
    {
        [$model] = self::TYPES[$type];

        return $model::query()->where('status', 'published')->whereIn('visibility', ['public', 'catalog']);
    }

    private function card(Wishlist $row, Model $item): array
    {
        [, , $path] = self::TYPES[$row->item_type];
        $regular = (float) $item->regular_price;
        $sale = (float) $item->sale_price;
        // A sale price below the regular price is what the customer pays; the regular price is shown struck through.
        [$price, $compare] = $sale > 0 && $sale < $regular ? [$sale, $regular] : [$regular, 0.0];

        return [
            'key' => "{$row->item_type}:{$row->item_id}",
            'type' => $row->item_type,
            'id' => $row->item_id,
            'title' => $item->title,
            'url' => $path.rawurlencode((string) ($item->slug ?: $item->id)),
            'image' => $item->thumbnailMedia?->thumb_url ?: $item->thumbnailMedia?->url,
            'price' => $price > 0 ? $price : null,
            'compare_price' => $compare > $price ? $compare : null,
            'currency' => $this->currencies->resolveCode($item->currency ?? null),
            'saved_at' => $row->created_at?->toISOString(),
        ];
    }
}
