<?php

namespace Modules\MultiVendor\Http\Controllers;

use App\Models\Media;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Modules\Ecommerce\Http\Controllers\Admin\EcommerceBundleController;
use Modules\Ecommerce\Http\Requests\SaveEcommerceBundleRequest;
use Modules\MultiVendor\Services\SellerPortalAccountService;

class SellerBundleController extends EcommerceBundleController
{
    protected function bundleData(SaveEcommerceBundleRequest $request): array
    {
        $data = $request->validated();
        $mediaId = $data['thumbnail_media_id'] ?? null;
        $product = $request->route('product');
        if ($mediaId && $mediaId !== $product?->thumbnail_media_id) {
            $owned = Media::query()->whereKey($mediaId)
                ->where('owner_user_id', $request->user('seller')->id)
                ->where('uploaded_by', $request->user('seller')->id)->exists();
            if (! $owned) {
                throw ValidationException::withMessages(['thumbnail_media_id' => 'Choose an image uploaded by your seller account.']);
            }
        }

        return [...$data, 'status' => 'draft'];
    }

    protected function owner(Request $request): ?int
    {
        return app(SellerPortalAccountService::class)->activeSeller($request->user('seller'))->id;
    }
}
