<?php

namespace Modules\Ecommerce\Services;

use App\Models\Customer;
use App\Services\CurrencyService;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Event;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Models\EcommerceProductVariant;

class EcommercePriceResolver
{
    public function __construct(private readonly CurrencyService $currencies) {}

    public function attachExtensions(
        Collection $products,
        Request $request,
        bool $includeDetails = false,
        ?Customer $customer = null,
    ): Collection {
        if ($products->isEmpty()) {
            return $products;
        }

        app(EcommerceBundleService::class)->prepareMany($products);

        $extensionsByProduct = collect(Event::dispatch(
            'ecommerce.storefront.products.extensions',
            [$products, $request, $includeDetails, $customer],
        ))
            ->filter(fn (mixed $extensions): bool => is_array($extensions))
            ->reduce(function (array $merged, array $extensions): array {
                foreach ($extensions as $productId => $productExtensions) {
                    if (is_array($productExtensions)) {
                        $merged[$productId] = array_replace_recursive(
                            $merged[$productId] ?? [],
                            $productExtensions,
                        );
                    }
                }

                return $merged;
            }, []);

        return $products->each(function (EcommerceProduct $product) use ($extensionsByProduct, $includeDetails): void {
            $extensions = $extensionsByProduct[$product->id] ?? [];
            if ($product->product_structure === 'bundle') {
                $extensions['bundle'] = $includeDetails ? $product->getAttribute('bundle_quote')
                    : Arr::except($product->getAttribute('bundle_quote'), ['components', 'choices']);
            }
            $product->setAttribute('storefront_extensions', $extensions);

            $quote = $this->quoteAttached($product);
            $pricingExtensions = ['pricing' => $this->storefrontPricing($quote)];
            if ($includeDetails && $product->relationLoaded('variants')) {
                $pricingExtensions['variant_pricing'] = [];
                foreach ($product->variants as $variant) {
                    $pricingExtensions['variant_pricing']['variant_'.$variant->id] = $this->storefrontPricing(
                        $this->quoteAttached($product, 1, $variant),
                    );
                }
            }

            $product->setAttribute(
                'storefront_extensions',
                array_replace_recursive($extensions, $pricingExtensions),
            );
        });
    }

    public function quote(
        EcommerceProduct $product,
        Request $request,
        int $quantity = 1,
        ?EcommerceProductVariant $variant = null,
    ): array {
        $product->loadMissing('categories');
        if ($variant) {
            $product->loadMissing(['variants' => fn ($query) => $query->where('is_active', true)]);
        }

        $this->attachExtensions(collect([$product]), $request, true);

        return $this->quoteAttached($product, $quantity, $variant);
    }

    public function quoteMany(
        Collection $lines,
        Request $request,
        ?Customer $customer = null,
    ): Collection {
        $bundleProducts = $lines->pluck('product')->filter()->where('product_structure', 'bundle');
        app(EcommerceBundleService::class)->load($bundleProducts);
        foreach ($lines as $line) {
            if ($line->product?->product_structure === 'bundle') {
                $line->setRelation('product', clone $line->product);
                app(EcommerceBundleService::class)->prepare($line->product, $line->configuration ?? []);
            }
        }
        $products = $lines->pluck('product')->filter()->values();
        $this->attachExtensions($products, $request, true, $customer);

        $quotes = $lines->mapWithKeys(fn (mixed $line): array => [
            (string) $line->id => $this->quoteAttached(
                $line->product,
                (int) $line->quantity,
                $line->variant,
                false,
            ),
        ]);

        $extensions = collect(Event::dispatch(
            'ecommerce.pricing.quotes.extensions',
            [$lines, $quotes, $request, $customer, $this->currencies->defaultCode()],
        ))
            ->filter(fn (mixed $value): bool => is_array($value))
            ->reduce(fn (array $merged, array $value): array => array_replace($merged, $value), []);

        return $quotes->mapWithKeys(fn (array $quote, string|int $id): array => [
            (string) $id => array_replace($quote, $extensions[$id] ?? []),
        ]);
    }

    public function quoteAttached(
        EcommerceProduct $product,
        int $quantity = 1,
        ?EcommerceProductVariant $variant = null,
        bool $includeProductOffer = true,
    ): array {
        if ($variant && (int) $variant->product_id !== (int) $product->id) {
            throw new \InvalidArgumentException('The selected variant does not belong to this product.');
        }

        $priceSource = $variant ?: $product;
        $regularPrice = (float) $priceSource->regular_price;
        $salePrice = $priceSource->sale_price !== null ? (float) $priceSource->sale_price : null;
        $standardPrice = $this->sellingPrice($regularPrice, $salePrice);
        $extensions = $product->getAttribute('storefront_extensions') ?? [];
        $pricing = data_get($extensions, 'b2b_wholesale', []);
        $tiers = $variant
            ? data_get($pricing, "variant_tiers.{$variant->id}", data_get($pricing, 'tiers', []))
            : data_get($pricing, 'tiers', []);
        $activeTier = collect(is_array($tiers) ? $tiers : [])
            ->filter(fn (mixed $tier): bool => is_array($tier)
                && (int) ($tier['minimum_quantity'] ?? 0) <= max(1, $quantity)
                && (float) ($tier['unit_price'] ?? $standardPrice) < $standardPrice)
            ->sortByDesc('minimum_quantity')
            ->first();
        $offer = $includeProductOffer
            ? ($variant
                ? data_get($extensions, 'offer_variants.variant_'.$variant->id)
                : data_get($extensions, 'offer'))
            : null;
        $offerPrice = is_numeric(data_get($offer, 'unit_price'))
            ? (float) data_get($offer, 'unit_price')
            : null;
        $tierPrice = $activeTier ? (float) $activeTier['unit_price'] : null;
        $usesOffer = $offerPrice !== null
            && $offerPrice < $standardPrice
            && ($tierPrice === null || $offerPrice < $tierPrice);
        $unitPrice = $usesOffer ? $offerPrice : ($tierPrice ?? $standardPrice);
        $compareAtPrice = $unitPrice < $standardPrice
            ? $standardPrice
            : ($standardPrice < $regularPrice ? $regularPrice : null);

        return [
            'regular_price' => number_format($regularPrice, 2, '.', ''),
            'compare_at_price' => $compareAtPrice !== null
                ? number_format($compareAtPrice, 2, '.', '')
                : null,
            'has_discount' => $compareAtPrice !== null,
            'unit_discount' => number_format(max(0, ($compareAtPrice ?? $unitPrice) - $unitPrice), 2, '.', ''),
            'offer_id' => $usesOffer ? data_get($offer, 'id') : null,
            'offer' => $usesOffer ? $offer : null,
            'offer_discount' => $usesOffer ? data_get($offer, 'discount_amount', 0) : 0,
            'coupon_allowed' => $usesOffer ? (bool) data_get($offer, 'coupon_allowed', false) : true,
            'standard_price' => number_format($standardPrice, 2, '.', ''),
            'unit_price' => number_format($unitPrice, 2, '.', ''),
            'quantity' => max(1, $quantity),
            'pricing_source' => $usesOffer ? 'offer' : ($activeTier ? ($pricing['source'] ?? 'b2b') : 'standard'),
            'pricing_rule_id' => $usesOffer ? data_get($offer, 'id') : ($activeTier ? ($pricing['rule_id'] ?? null) : null),
            'minimum_quantity' => $usesOffer ? 1 : ($activeTier['minimum_quantity'] ?? 1),
            'can_purchase' => (bool) data_get($extensions, 'purchase_access.can_purchase', true),
            'bundle' => $product->product_structure === 'bundle'
                ? [...Arr::except($product->getAttribute('bundle_quote'), ['choices']), 'components' => array_map(
                    fn (array $component): array => Arr::except($component, ['variants']),
                    $product->getAttribute('bundle_quote')['components'],
                )] : null,
        ];
    }

    private function storefrontPricing(array $quote): array
    {
        return [
            'regular_price' => $quote['regular_price'],
            'standard_price' => $quote['standard_price'],
            'unit_price' => $quote['unit_price'],
            'compare_at_price' => $quote['compare_at_price'],
            'has_discount' => $quote['has_discount'],
            'unit_discount' => $quote['unit_discount'],
            'source' => $quote['pricing_source'],
            'rule_id' => $quote['pricing_rule_id'],
            'minimum_quantity' => $quote['minimum_quantity'],
        ];
    }

    private function sellingPrice(float $regularPrice, ?float $salePrice): float
    {
        return $salePrice !== null && $salePrice >= 0 && $salePrice < $regularPrice
            ? $salePrice
            : $regularPrice;
    }
}
