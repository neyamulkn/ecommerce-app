<?php

namespace Modules\MultiVendor\Http\Requests;

use App\Models\Media;
use Illuminate\Support\Facades\Event;
use Illuminate\Validation\Validator;
use Modules\Ecommerce\Http\Requests\SaveEcommerceProductRequest;
use Modules\MultiVendor\Models\Seller;

class SaveSellerProductRequest extends SaveEcommerceProductRequest
{
    public function authorize(): bool
    {
        $user = $this->user('seller');
        if (! $user) {
            return false;
        }

        $product = $this->route('product');
        if (! $product) {
            return true;
        }

        abort_unless(Seller::query()
            ->where('user_id', $user->id)
            ->where('status', 'active')
            ->whereKey($product->seller_id)
            ->exists(), 404);

        return true;
    }

    protected function prepareForValidation(): void
    {
        $seller = Seller::query()
            ->where('user_id', $this->user('seller')?->id)
            ->where('status', 'active')
            ->first();

        $this->merge([
            'seller_id' => $seller?->id,
            'status' => 'draft',
            'is_featured' => false,
            'visibility' => $this->route('product')?->visibility ?? 'public',
        ]);
    }

    protected function validateMediaAccess(Validator $validator): void
    {
        $userId = $this->user('seller')?->id;
        $mediaIds = collect([$this->input('thumbnail_media_id')])
            ->merge($this->input('gallery_media_ids', []))
            ->merge(collect($this->input('variants', []))->pluck('image_media_id'))
            ->filter()
            ->map(fn (mixed $id): int => (int) $id)
            ->unique();

        if (! $userId || $mediaIds->isEmpty()) {
            return;
        }

        // Keep existing images attached by an admin; new images must belong to this seller.
        $product = $this->route('product');
        $existingIds = $product ? collect([$product->thumbnail_media_id])
            ->merge($product->gallery()->pluck('media.id'))
            ->merge($product->variants()->whereNotNull('image_media_id')->pluck('image_media_id'))
            ->filter()
            ->map(fn (mixed $id): int => (int) $id) : collect();
        $newIds = $mediaIds->diff($existingIds)->values();

        if ($newIds->isEmpty()) {
            return;
        }

        $ownedCount = Media::query()
            ->whereKey($newIds)
            ->where('visibility', 'public')
            ->where('owner_user_id', $userId)
            ->where('uploaded_by', $userId)
            ->count();

        if ($ownedCount !== $newIds->count()) {
            $validator->errors()->add('media', 'Select only images uploaded by your seller account.');
        }
    }

    public function after(): array
    {
        return [
            ...parent::after(),
            function (Validator $validator): void {
                Event::dispatch('seller.product.validating', [$validator, $this->all()]);
            },
        ];
    }
}
