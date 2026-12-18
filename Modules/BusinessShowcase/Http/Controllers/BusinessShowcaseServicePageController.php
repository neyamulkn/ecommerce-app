<?php

namespace Modules\BusinessShowcase\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Contracts\View\View;
use Modules\BusinessShowcase\Services\BusinessShowcaseServiceCatalogService;

class BusinessShowcaseServicePageController extends Controller
{
    public function __construct(private readonly BusinessShowcaseServiceCatalogService $serviceCatalog) {}

    public function __invoke(string $slug): View
    {
        $service = $this->serviceCatalog->details($slug);

        return view('frontend', [
            'frontendRouteSeo' => $this->serviceCatalog->seo($service),
        ]);
    }
}
