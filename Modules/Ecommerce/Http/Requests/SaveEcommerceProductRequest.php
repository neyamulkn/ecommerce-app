<?php

namespace Modules\Ecommerce\Http\Requests;

use App\Models\Media;
use App\Support\ModuleStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Event;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;
use Modules\Ecommerce\Models\EcommerceProductVariant;

class SaveEcommerceProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $sellerEnabled = ModuleStatus::enabled('multi-vendor');
        $productId = $this->route('product')?->id;
        $sellerRules = [Rule::excludeIf(! $sellerEnabled)];
        if ($sellerEnabled) {
            $sameSeller = $productId
                && (int) $this->input('seller_id') === (int) $this->route('product')->seller_id;
            $sellerExists = Rule::exists('sellers', 'id')->whereNull('deleted_at');
            if (! $sameSeller) {
                $sellerExists->where('status', 'active');
            }
            $sellerRules = ['nullable', 'integer', $sellerExists];
        }

        return [
            'title' => ['required', 'string', 'max:255'],
            'slug' => ['required', 'string', 'max:255', Rule::unique('ecommerce_products', 'slug')->ignore($productId)],
            'short_description' => ['required', 'string', 'max:2000'],
            'description' => ['nullable', 'string'],
            'product_type' => ['required', Rule::in(['physical', 'digital'])],
            'cost_price' => ['nullable', 'numeric', 'min:0'],
            'regular_price' => ['required', 'numeric', 'min:0'],
            'sale_price' => ['nullable', 'numeric', 'min:0', 'lte:regular_price'],
            'sku' => ['nullable', 'string', 'max:255', Rule::unique('ecommerce_products', 'sku')->ignore($productId)],
            'barcode' => ['nullable', 'string', 'max:255'],
            'condition' => ['required', Rule::in(['new', 'used', 'refurbished'])],
            'stock' => ['required', 'integer', 'min:0'],
            'low_stock_threshold' => ['required', 'integer', 'min:0'],
            'unit' => ['required', 'string', 'max:50'],
            'manage_stock' => ['required', 'boolean'],
            'allow_backorders' => ['required', 'boolean'],
            'minimum_order_quantity' => ['required', 'integer', 'min:1'],
            'maximum_order_quantity' => ['nullable', 'integer', 'gte:minimum_order_quantity'],
            'maximum_per_customer' => ['nullable', 'integer', 'min:1'],
            'categories.primary.id' => ['required', 'integer', Rule::exists('categories', 'id')->where('module_key', 'ecommerce')],
            'brand' => ['nullable', 'string', 'max:255'],
            'seller_id' => $sellerRules,
            'collection_ids' => ['nullable', 'array', 'max:100'],
            'collection_ids.*' => [
                'integer',
                'distinct',
                Rule::exists('ecommerce_collections', 'id')
                    ->where('mode', 'manual'),
            ],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:100'],
            'thumbnail_media_id' => ['nullable', 'integer', Rule::exists('media', 'id')->where('visibility', 'public')],
            'feature_image_alt' => ['nullable', 'string', 'max:255'],
            'gallery_media_ids' => ['nullable', 'array', 'max:50'],
            'gallery_media_ids.*' => ['integer', 'distinct', Rule::exists('media', 'id')->where('visibility', 'public')],
            'video_source' => ['nullable', 'string', 'max:30'],
            'video_url' => ['nullable', 'string', 'max:2000'],
            'shipping_type' => ['required_if:product_type,physical', 'nullable', Rule::in(['free', 'flat', 'zone', 'calculated'])],
            'shipping_cost' => ['nullable', 'numeric', 'min:0'],
            'shipping_time' => ['nullable', 'string', 'max:255'],
            'shipping_class' => ['nullable', 'string', 'max:255'],
            'handling_time' => ['nullable', 'integer', 'min:0'],
            'weight' => ['nullable', 'numeric', 'min:0'],
            'length' => ['nullable', 'numeric', 'min:0'],
            'width' => ['nullable', 'numeric', 'min:0'],
            'height' => ['nullable', 'numeric', 'min:0'],
            'package_weight' => ['nullable', 'numeric', 'min:0'],
            'package_length' => ['nullable', 'numeric', 'min:0'],
            'package_width' => ['nullable', 'numeric', 'min:0'],
            'package_height' => ['nullable', 'numeric', 'min:0'],
            'hs_code' => ['nullable', 'string', 'max:255'],
            'contains_battery' => ['required', 'boolean'],
            'is_fragile' => ['required', 'boolean'],
            'cod_allowed' => ['sometimes', 'boolean'],
            'warranty_profile' => ['required', 'string', 'max:100'],
            'return_profile' => ['required', 'string', 'max:100'],
            'cancellation_policy' => ['required', Rule::in(['standard', 'final-sale'])],
            'digital_file_type' => ['nullable', Rule::in(['upload', 'url'])],
            'digital_file_url' => ['nullable', 'string', 'max:2000'],
            'variation_attributes' => ['nullable', 'array'],
            'variants' => ['nullable', 'array', 'max:100'],
            'variants.*.id' => ['nullable', 'integer'],
            'variants.*.combination' => ['required', 'array'],
            'variants.*.sku' => ['nullable', 'string', 'max:255'],
            'variants.*.barcode' => ['nullable', 'string', 'max:255'],
            'variants.*.cost_price' => ['nullable', 'numeric', 'min:0'],
            'variants.*.regular_price' => ['required', 'numeric', 'min:0'],
            'variants.*.sale_price' => ['nullable', 'numeric', 'min:0'],
            'variants.*.stock' => ['required', 'integer', 'min:0'],
            'variants.*.low_stock_threshold' => ['required', 'integer', 'min:0'],
            'variants.*.weight' => ['nullable', 'numeric', 'min:0'],
            'variants.*.image_media_id' => ['nullable', 'integer', Rule::exists('media', 'id')->where('visibility', 'public')],
            'variants.*.is_active' => ['required', 'boolean'],
            'specifications' => ['nullable', 'array'],
            'extensions' => ['nullable', 'array'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:1000'],
            'status' => ['required', Rule::in(['draft', 'published', 'scheduled', 'archived'])],
            'visibility' => ['required', Rule::in(['public', 'private', 'catalog'])],
            'is_featured' => ['required', 'boolean'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $this->validateVariantPrices($validator);
                $this->validateVariantSkus($validator);
                $this->validateMediaAccess($validator);

                Event::dispatch('ecommerce.product.validating', [$validator, $this->all()]);
            },
        ];
    }

    private function validateVariantPrices(Validator $validator): void
    {
        foreach ($this->input('variants', []) as $index => $variant) {
            $regularPrice = $variant['regular_price'] ?? null;
            $salePrice = $variant['sale_price'] ?? null;

            if ($salePrice !== null && $salePrice !== '' && is_numeric($regularPrice)
                && is_numeric($salePrice) && (float) $salePrice > (float) $regularPrice) {
                $validator->errors()->add(
                    "variants.{$index}.sale_price",
                    'Variant sale price must be less than or equal to its regular price.',
                );
            }
        }
    }

    private function validateVariantSkus(Validator $validator): void
    {
        $skus = collect($this->input('variants', []))
            ->pluck('sku')
            ->filter(fn (mixed $sku): bool => is_string($sku) && trim($sku) !== '')
            ->map(fn (string $sku): string => trim($sku));

        $duplicateSkus = $skus
            ->map(fn (string $sku): string => mb_strtolower($sku))
            ->duplicates()
            ->unique();

        foreach ($this->input('variants', []) as $index => $variant) {
            $sku = trim((string) ($variant['sku'] ?? ''));
            if ($sku !== '' && $duplicateSkus->contains(mb_strtolower($sku))) {
                $validator->errors()->add(
                    "variants.{$index}.sku",
                    'Each product variant must have a unique SKU.',
                );
            }
        }

        if ($skus->isEmpty()) {
            return;
        }

        $productId = $this->route('product')?->id;
        $existingSkus = EcommerceProductVariant::query()
            ->whereIn('sku', $skus->unique()->values())
            ->when($productId, fn ($query) => $query->where('product_id', '!=', $productId))
            ->pluck('sku')
            ->map(fn (string $sku): string => mb_strtolower($sku));

        foreach ($this->input('variants', []) as $index => $variant) {
            $sku = trim((string) ($variant['sku'] ?? ''));
            if ($sku !== '' && $existingSkus->contains(mb_strtolower($sku))) {
                $validator->errors()->add(
                    "variants.{$index}.sku",
                    'This variant SKU is already used by another product.',
                );
            }
        }
    }

    protected function validateMediaAccess(Validator $validator): void
    {
        $user = $this->user();
        $mediaIds = collect([$this->input('thumbnail_media_id')])
            ->merge($this->input('gallery_media_ids', []))
            ->merge(collect($this->input('variants', []))->pluck('image_media_id'))
            ->filter()
            ->map(fn (mixed $id): int => (int) $id)
            ->unique()
            ->values();

        if ($mediaIds->isEmpty()) {
            return;
        }

        if (! $user) {
            $validator->errors()->add('media', 'Authentication is required to select media.');

            return;
        }

        if ($user->hasPermission('media-view_all')) {
            return;
        }

        $accessibleCount = Media::query()
            ->whereKey($mediaIds)
            ->where('visibility', 'public')
            ->where(fn ($query) => $query
                ->where('uploaded_by', $user->id)
                ->orWhere('owner_user_id', $user->id))
            ->count();

        if ($accessibleCount !== $mediaIds->count()) {
            $validator->errors()->add('media', 'One or more selected media files are not accessible.');
        }
    }
}
