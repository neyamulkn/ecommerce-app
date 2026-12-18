<?php

namespace Modules\Ecommerce\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use App\Support\ModuleStatus;
use Illuminate\Http\Request;
use Modules\Ecommerce\Http\Requests\SaveEcommerceBundleRequest;
use Modules\Ecommerce\Http\Resources\EcommerceBundleResource;
use Modules\Ecommerce\Models\EcommerceProduct;
use Modules\Ecommerce\Services\EcommerceBundleService;

class EcommerceBundleController extends Controller
{
    public function __construct(private readonly EcommerceBundleService $bundles) {}

    public function index(Request $request)
    {
        $page = EcommerceProduct::query()->where('product_structure', 'bundle')
            ->with('thumbnailMedia')
            ->when($this->owner($request), fn ($query, $id) => $query->where('seller_id', $id))
            ->when($request->input('search'), fn ($query, $search) => $query->where('title', 'like', '%'.mb_substr($search, 0, 100).'%'))
            ->latest('id')->paginate(20);

        $this->bundles->load($page->getCollection());
        foreach ($page as $product) {
            $this->bundles->prepare($product);
        }

        return ApiResponse::paginated($page, EcommerceBundleResource::collection($page->getCollection())->resolve($request));
    }

    public function candidates(Request $request)
    {
        $owner = $this->owner($request);
        if ($request->filled('bundle_product_id')) {
            $product = EcommerceProduct::query()->where('product_structure', 'bundle')->findOrFail($request->integer('bundle_product_id'));
            $this->assertOwner($request, $product);
            $owner = $product->seller_id;
        }
        $page = EcommerceProduct::query()->where('product_structure', '!=', 'bundle')
            ->where('product_type', 'physical')
            ->where('status', 'published')->where('visibility', 'public')
            ->when(ModuleStatus::enabled('multi-vendor'), fn ($query) => $query->where('seller_id', $owner))
            ->where('title', 'like', '%'.mb_substr((string) $request->input('search'), 0, 100).'%')
            ->with(['thumbnailMedia', 'variants' => fn ($query) => $query->where('is_active', true)])
            ->orderBy('title')->paginate(20);

        return ApiResponse::paginated($page, EcommerceBundleResource::collection($page->getCollection())->resolve($request));
    }

    public function show(Request $request, EcommerceProduct $product)
    {
        abort_unless($product->product_structure === 'bundle', 404);
        $this->assertOwner($request, $product);

        $this->bundles->load(collect([$product]));

        return ApiResponse::success(new EcommerceBundleResource($product->load('thumbnailMedia')));
    }

    public function store(SaveEcommerceBundleRequest $request)
    {
        return ApiResponse::success(new EcommerceBundleResource($this->bundles->save($this->bundleData($request), sellerId: $this->owner($request))), 'Bundle created.', 201);
    }

    public function update(SaveEcommerceBundleRequest $request, EcommerceProduct $product)
    {
        abort_unless($product->product_structure === 'bundle', 404);
        $this->assertOwner($request, $product);

        return ApiResponse::success(new EcommerceBundleResource($this->bundles->save($this->bundleData($request), $product)), 'Bundle updated.');
    }

    protected function owner(Request $request): ?int
    {
        return null;
    }

    protected function bundleData(SaveEcommerceBundleRequest $request): array
    {
        return $request->validated();
    }

    private function assertOwner(Request $request, EcommerceProduct $product): void
    {
        $owner = $this->owner($request);
        abort_if($owner && (int) $product->seller_id !== $owner, 404);
    }
}
