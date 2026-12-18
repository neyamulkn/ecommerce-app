<?php

namespace Modules\Ecommerce\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Support\Arr;
use Modules\Ecommerce\Http\Requests\QuoteEcommerceBundleRequest;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Services\EcommerceBundleService;
use Modules\Ecommerce\Services\EcommercePriceResolver;

class EcommerceBundleQuoteController extends Controller
{
    public function __invoke(QuoteEcommerceBundleRequest $request, EcommerceProduct $product, EcommerceBundleService $bundles, EcommercePriceResolver $prices)
    {
        abort_unless($product->product_structure === 'bundle' && $product->status === 'published' && $product->visibility === 'public', 404);
        $data = $request->validated();
        $bundles->prepare($product, $data['configuration'] ?? [], true);
        $pricing = $prices->quote($product, $request, $data['quantity']);

        return ApiResponse::success(['bundle' => $pricing['bundle'], 'pricing' => Arr::except($pricing, ['bundle'])]);
    }
}
