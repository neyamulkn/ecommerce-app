<?php

namespace Modules\Ecommerce\Services;

use App\Support\ModuleStatus;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceProductBundle;
use Modules\Ecommerce\Models\EcommerceProductVariant;

class EcommerceBundleService
{
    public function save(array $data, ?EcommerceProduct $product = null, ?int $sellerId = null): EcommerceProduct
    {
        return DB::transaction(function () use ($data, $product, $sellerId): EcommerceProduct {
            $isMix = ($data['bundle_type'] ?? 'fixed') === 'mix_match';
            if ($product) {
                $product = EcommerceProduct::query()->whereKey($product->id)->lockForUpdate()->firstOrFail();
            }
            $components = EcommerceProduct::query()->whereKey(collect($data['items'])->pluck('component_product_id'))
                ->with(['variants' => fn ($query) => $query->where('is_active', true)])
                ->lockForUpdate()->get()->keyBy('id');
            $ownerId = $product?->seller_id ?? $sellerId;
            foreach ($data['items'] as $index => $item) {
                $component = $components->get($item['component_product_id']);
                if (! $component || $component->product_structure === 'bundle' || $component->product_type !== 'physical'
                    || $component->id === $product?->id
                    || (int) $component->seller_id !== (int) $ownerId
                    || $component->status !== 'published' || $component->visibility !== 'public') {
                    throw ValidationException::withMessages(["items.{$index}" => 'Choose published physical components owned by the same seller. Nested bundles are not supported.']);
                }
                if ($component->variants->isNotEmpty()
                    && $item['variant_policy'] === 'fixed'
                    && ! $component->variants->contains('id', $item['component_variant_id'] ?? null)) {
                    throw ValidationException::withMessages(["items.{$index}.component_variant_id" => 'Choose an active variant of this component.']);
                }
                if ($component->variants->isEmpty() && filled($item['component_variant_id'] ?? null)) {
                    throw ValidationException::withMessages(["items.{$index}.component_variant_id" => 'This product has no active variants.']);
                }
                if ($component->variants->isEmpty() && ! empty($component->variation_attributes)) {
                    throw ValidationException::withMessages(["items.{$index}" => 'This component has no active variants.']);
                }
            }
            if ($isMix) {
                $required = (int) $data['required_items'];
                if ($required < 2 || $required > 20 || (! ($data['allow_repeated_items'] ?? false) && count($data['items']) < $required)) {
                    throw ValidationException::withMessages(['required_items' => 'Add enough eligible products for the number customers must choose.']);
                }
                $prices = collect($data['items'])->map(function ($item) use ($components): int {
                    $component = $components->get($item['component_product_id']);
                    $sources = $component->variants->isEmpty() ? collect([$component])
                        : ($item['variant_policy'] === 'customer_choice' ? $component->variants : $component->variants->where('id', $item['component_variant_id']));

                    return (int) round((float) $sources->min(fn ($source) => $source->sale_price !== null && $source->sale_price < $source->regular_price ? $source->sale_price : $source->regular_price) * 100);
                })->sort()->values();
                $minimumTotal = ($data['allow_repeated_items'] ?? false) ? $prices->first() * $required : $prices->take($required)->sum();
                if ($data['pricing_type'] !== 'fixed_price' || (int) round((float) $data['pricing_value'] * 100) > $minimumTotal) {
                    throw ValidationException::withMessages(['pricing_value' => 'Use a fixed bundle price no higher than the cheapest allowed selection total.']);
                }
            }
            if ($ownerId && $data['status'] === 'published' && $product?->status !== 'published') {
                Event::dispatch('ecommerce.product.publishing', [['seller_id' => $ownerId, 'additional' => 1]]);
            }
            $attributes = collect($data)->only(['title', 'slug', 'sku', 'short_description', 'description', 'thumbnail_media_id', 'status', 'visibility'])->all();
            $attributes['short_description'] = $data['short_description'] ?? '';
            $attributes += [
                'product_structure' => 'bundle',
                'product_type' => $components->contains('product_type', 'physical') ? 'physical' : 'digital',
                'regular_price' => 0, 'sale_price' => null, 'stock' => 0,
                'manage_stock' => true, 'allow_backorders' => false,
                'variation_attributes' => [], 'minimum_order_quantity' => 1,
                'shipping_type' => 'free',
            ];
            if (ModuleStatus::enabled('multi-vendor')) {
                $attributes['seller_id'] = $ownerId;
            }
            $product ??= new EcommerceProduct;
            $product->fill($attributes)->save();
            $bundle = EcommerceProductBundle::query()->updateOrCreate(['product_id' => $product->id], [
                'bundle_type' => $isMix ? 'mix_match' : 'fixed', 'pricing_type' => $data['pricing_type'],
                'required_items' => $isMix ? (int) $data['required_items'] : null,
                'allow_repeated_items' => $isMix && (bool) ($data['allow_repeated_items'] ?? false),
                'pricing_value' => $data['pricing_type'] === 'component_total' ? null : $data['pricing_value'],
            ]);
            $retainedIds = [];
            foreach ($data['items'] as $index => $item) {
                $savedItem = $bundle->items()->updateOrCreate(['component_product_id' => $item['component_product_id']], [
                    ...$item,
                    'quantity' => $isMix ? 1 : $item['quantity'],
                    'component_variant_id' => $item['variant_policy'] === 'fixed' ? ($item['component_variant_id'] ?? null) : null,
                    'sort_order' => $index,
                ]);
                $retainedIds[] = $savedItem->id;
            }
            $bundle->items()->whereNotIn('id', $retainedIds)->delete();
            $product->unsetRelation('bundle');
            $quote = $this->resolve($product);
            if ($quote['unit_price'] <= 0 || $quote['unit_price'] > $quote['regular_total']) {
                throw ValidationException::withMessages(['pricing_value' => 'Bundle price must be positive and cannot exceed the component total.']);
            }
            $product->update(['regular_price' => $quote['regular_total'], 'sale_price' => $quote['unit_price'] < $quote['regular_total'] ? $quote['unit_price'] : null]);

            $product = $product->fresh();
            $this->load(collect([$product]));

            return $product->load('thumbnailMedia');
        });
    }

    public function load(Collection $products): void
    {
        (new \Illuminate\Database\Eloquent\Collection($products->where('product_structure', 'bundle')->all()))->loadMissing([
            'bundle.items.product' => fn ($query) => $query->select([
                'id', 'title', 'slug', 'sku', 'product_type', 'product_structure',
                'regular_price', 'sale_price', 'stock', 'manage_stock', 'allow_backorders',
                'status', 'visibility', 'variation_attributes', 'shipping_type', 'shipping_cost',
                'shipping_class', 'handling_time', 'cod_allowed', 'weight', 'length', 'width', 'height',
                'package_weight', 'package_length', 'package_width', 'package_height',
                'minimum_order_quantity', 'maximum_order_quantity', 'return_profile', 'cancellation_policy', 'deleted_at',
            ])->when(ModuleStatus::enabled('multi-vendor'), fn ($query) => $query->addSelect('seller_id')),
            'bundle.items.product.variants' => fn ($query) => $query->where('is_active', true)
                ->select(['id', 'product_id', 'sku', 'combination', 'regular_price', 'sale_price', 'stock', 'weight', 'is_active', 'sort_order']),
        ]);
    }

    public function prepareMany(Collection $products): void
    {
        $this->load($products);
        foreach ($products as $product) {
            if ($product->product_structure === 'bundle' && ! $product->getAttribute('bundle_quote')) {
                $this->prepare($product);
            }
        }
    }

    public function resolve(EcommerceProduct $product, array $configuration = [], bool $strict = false): array
    {
        if (isset($configuration['bundle_variants']) && (! is_array($configuration['bundle_variants'])
            || collect($configuration['bundle_variants'])->contains(fn ($id) => ! is_numeric($id)))) {
            throw ValidationException::withMessages(['configuration' => 'Invalid bundle variant selection.']);
        }
        $this->load(collect([$product]));
        $items = $product->bundle?->items;
        if (! $items || $items->count() < 2) {
            throw ValidationException::withMessages(['bundle' => 'This bundle is unavailable.']);
        }
        $mix = $product->bundle->bundle_type === 'mix_match';
        $selection = $mix ? ($configuration['bundle_items'] ?? []) : [];
        if (! is_array($selection) || collect($selection)->contains(fn ($quantity) => ! is_numeric($quantity) || (int) $quantity != $quantity || $quantity < 1 || $quantity > 20)) {
            throw ValidationException::withMessages(['configuration' => 'Invalid bundle item quantities.']);
        }
        $selectionComplete = ! $mix || (collect(array_keys($selection))->diff($items->modelKeys())->isEmpty()
            && array_sum($selection) === $product->bundle->required_items
            && ($product->bundle->allow_repeated_items || collect($selection)->every(fn ($quantity) => (int) $quantity === 1)));
        if ($strict && ! $selectionComplete) {
            throw ValidationException::withMessages(['configuration' => "Choose exactly {$product->bundle->required_items} eligible items for this bundle."]);
        }
        $components = [];
        $total = 0;
        $available = true;
        $stock = 100000;
        $shipping = 0;
        foreach ($items as $item) {
            $component = $item->product;
            $variantId = $item->variant_policy === 'customer_choice'
                ? ($configuration['bundle_variants'][$item->id] ?? null)
                : $item->component_variant_id;
            $variant = $component?->variants->firstWhere('id', (int) $variantId);
            if ((! $strict || ($mix && empty($selection[$item->id]))) && ! $variantId && ! $variant && $component?->variants->isNotEmpty() && $item->variant_policy === 'customer_choice') {
                $variant = $component->variants->first();
            }
            $valid = $component && ! $component->trashed() && $component->status === 'published'
                && $component->visibility === 'public' && $component->product_structure !== 'bundle' && $component->product_type === 'physical'
                && (int) $component->seller_id === (int) $product->seller_id
                && ($component->variants->isEmpty() ? ! $variantId && empty($component->variation_attributes) : (bool) $variant);
            if ($strict && (! $mix || ! empty($selection[$item->id])) && ! $valid) {
                throw ValidationException::withMessages(['configuration' => 'Choose a valid variant for every bundle component.']);
            }
            $source = $variant ?: $component;
            $regular = (float) ($source?->regular_price ?? 0);
            $sale = $source?->sale_price;
            $price = $sale !== null && (float) $sale < $regular ? (float) $sale : $regular;
            $units = $mix ? 1 : (int) $item->quantity;
            $total += (int) round($price * 100) * $units;
            $componentStock = $component?->manage_stock && ! $component->allow_backorders
                ? max(0, intdiv((int) ($source?->stock ?? 0), $units)) : 100000;
            if ($component?->maximum_order_quantity) {
                $componentStock = min($componentStock, intdiv((int) $component->maximum_order_quantity, $units));
            }
            $stock = min($stock, $componentStock);
            $available = $available && $valid && $componentStock > 0;
            if ($component?->product_type === 'physical' && $component->shipping_type !== 'free') {
                $shipping += (float) $component->shipping_cost;
            }
            $components[] = [
                'id' => $item->id, 'product_id' => $item->component_product_id,
                'variant_id' => $variant?->id, 'title' => $component?->title,
                'sku' => $variant?->sku ?: $component?->sku, 'quantity' => $units,
                'unit_price' => $price, 'variant' => $variant?->combination,
                'manage_stock' => (bool) $component?->manage_stock, 'allow_backorders' => (bool) $component?->allow_backorders,
                'in_stock' => $valid && $componentStock > 0, 'available_quantity' => $valid ? $componentStock : 0,
                'shipping_cost' => $component?->product_type === 'physical' && $component->shipping_type !== 'free' ? (float) $component->shipping_cost : 0,
                'variant_policy' => $item->variant_policy,
                'variants' => $item->variant_policy === 'customer_choice'
                    ? $component?->variants->map(fn ($option) => ['id' => $option->id, 'sku' => $option->sku, 'stock' => $option->stock, 'combination' => $option->combination])->values()->all() : [],
            ];
        }
        $choices = $mix ? $components : [];
        if ($mix) {
            if (! array_key_exists('bundle_items', $configuration)) {
                $selection = $this->defaultMixSelection($choices, $product->bundle->required_items, $product->bundle->allow_repeated_items, true);
                if (array_sum($selection) < $product->bundle->required_items) {
                    $selection = $this->defaultMixSelection($choices, $product->bundle->required_items, $product->bundle->allow_repeated_items, false);
                }
                $selectionComplete = array_sum($selection) === $product->bundle->required_items;
            }
            $components = array_values(array_filter($components, fn ($row) => ! empty($selection[$row['id']])));
            $total = 0;
            $stock = 100000;
            $shipping = 0;
            $available = $selectionComplete;
            foreach ($components as &$row) {
                $row['quantity'] = (int) $selection[$row['id']];
                $total += (int) round($row['unit_price'] * 100) * $row['quantity'];
                $stock = min($stock, intdiv((int) $row['available_quantity'], $row['quantity']));
                $available = $available && $row['in_stock'];
                $shipping += $row['shipping_cost'];
            }
            unset($row);
        }
        $value = (float) $product->bundle->pricing_value;
        $payable = match ($product->bundle->pricing_type) {
            'fixed_price' => (int) round($value * 100),
            'percentage' => (int) round($total * (1 - $value / 100)),
            'fixed_discount' => $total - (int) round($value * 100),
            default => $total,
        };
        if ($strict && ($payable <= 0 || $payable > $total)) {
            throw ValidationException::withMessages(['bundle' => 'The bundle pricing changed. This selection is no longer available.']);
        }
        $available = $available && $payable > 0 && $payable <= $total;

        return [
            'id' => $product->bundle->id, 'bundle_type' => $product->bundle->bundle_type,
            'required_items' => $product->bundle->required_items,
            'allow_repeated_items' => $product->bundle->allow_repeated_items,
            'selection_complete' => $selectionComplete,
            ...($mix ? ['choices' => $choices] : []),
            'pricing_type' => $product->bundle->pricing_type,
            'regular_total' => $total / 100, 'unit_price' => max(0, $payable) / 100,
            'stock_quantity' => $available ? $stock : 0, 'in_stock' => $available,
            'shipping_cost' => $shipping, 'components' => $components,
        ];
    }

    private function defaultMixSelection(array $choices, int $required, bool $repeat, bool $stockAware): array
    {
        $selection = [];
        foreach (collect($choices)->sortBy('unit_price') as $choice) {
            $capacity = $stockAware ? (int) $choice['available_quantity'] : $required;
            $quantity = min($required - array_sum($selection), $repeat ? $capacity : min(1, $capacity));
            if ($quantity > 0) {
                $selection[$choice['id']] = $quantity;
            }
            if (array_sum($selection) === $required) {
                break;
            }
        }

        return $selection;
    }

    public function prepare(EcommerceProduct $product, array $configuration = [], bool $strict = false): array
    {
        $quote = $this->resolve($product, $configuration, $strict);
        $product->regular_price = $quote['regular_total'];
        $product->sale_price = $quote['unit_price'] < $quote['regular_total'] ? $quote['unit_price'] : null;
        $product->stock = $quote['stock_quantity'];
        $product->shipping_type = $quote['shipping_cost'] > 0 ? 'flat' : 'free';
        $product->shipping_cost = $quote['shipping_cost'];
        $quantities = collect($quote['components'])->pluck('quantity', 'id');
        $components = $product->bundle->items->filter(fn ($item) => $quantities->has($item->id));
        $product->minimum_order_quantity = max(1, (int) $components->max(fn ($item) => (int) ceil(max(1, (int) $item->product?->minimum_order_quantity) / $quantities[$item->id])));
        $maximums = $components->filter(fn ($item) => $item->product?->maximum_order_quantity)
            ->map(fn ($item) => (int) floor($item->product->maximum_order_quantity / $quantities[$item->id]));
        $product->maximum_order_quantity = $maximums->isEmpty() ? null : $maximums->min();
        $product->cancellation_policy = $components->contains(fn ($item) => $item->product?->cancellation_policy === 'final-sale') ? 'final-sale' : 'standard';
        $product->return_profile = $components->contains(fn ($item) => $item->product?->return_profile === 'non-returnable') ? 'non-returnable' : 'store-default';
        $quote['minimum_order_quantity'] = $product->minimum_order_quantity;
        $quote['maximum_order_quantity'] = $product->maximum_order_quantity;
        $product->setAttribute('bundle_quote', $quote);

        return $quote;
    }

    public function lockComponents(Collection $products): void
    {
        if ($products->isEmpty()) {
            return;
        }
        $ids = EcommerceProductBundle::query()->whereIn('product_id', $products->pluck('id'))->pluck('id');
        $componentIds = DB::table('ecommerce_product_bundle_items')->whereIn('bundle_id', $ids)->pluck('component_product_id')->unique()->sort();
        EcommerceProduct::withTrashed()->whereKey($componentIds)->orderBy('id')->lockForUpdate()->get();
        EcommerceProductVariant::query()->whereIn('product_id', $componentIds)->orderBy('id')->lockForUpdate()->get();
    }

    public function assertCheckoutStock(Collection $items, Collection $products, Collection $variants): void
    {
        $this->load($products);
        $demands = [];
        foreach ($items as $item) {
            $product = $products->get($item->product_id);
            if ($product?->product_structure === 'bundle') {
                $quote = $this->resolve($product, $item->configuration ?? [], true);
                $components = $quote['components'];
            } else {
                $components = [['product_id' => $item->product_id, 'variant_id' => $item->variant_id, 'quantity' => 1]];
            }
            foreach ($components as $component) {
                $key = $component['product_id'].':'.($component['variant_id'] ?? 0);
                $demands[$key] ??= [...$component, 'units' => 0];
                $demands[$key]['units'] += (int) $item->quantity * (int) $component['quantity'];
            }
        }
        $demandProducts = EcommerceProduct::query()->whereKey(array_column($demands, 'product_id'))->get()->keyBy('id');
        $demandVariants = EcommerceProductVariant::query()->whereKey(array_filter(array_column($demands, 'variant_id')))->get()->keyBy('id');
        foreach ($demands as $demand) {
            $product = $demandProducts->get($demand['product_id']);
            $variant = $demand['variant_id'] ? $demandVariants->get($demand['variant_id']) : null;
            if ($product->manage_stock && ! $product->allow_backorders && $demand['units'] > (int) ($variant?->stock ?? $product->stock)) {
                throw ValidationException::withMessages(['items' => "Not enough stock for {$product->title}, including all selected bundles."]);
            }
        }
    }
}
