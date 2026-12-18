<?php

namespace Modules\BusinessShowcase\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Contracts\View\View;
use Modules\BusinessShowcase\Services\BusinessShowcaseCatalogService;

class BusinessShowcaseProductPageController extends Controller
{
    public function __construct(private readonly BusinessShowcaseCatalogService $catalogService) {}

    public function __invoke(string $slug): View
    {
        $product = $this->catalogService->details($slug);

        return view('frontend', [
            'frontendRouteSeo' => $this->catalogService->seo($product),
        ]);
    }
}
