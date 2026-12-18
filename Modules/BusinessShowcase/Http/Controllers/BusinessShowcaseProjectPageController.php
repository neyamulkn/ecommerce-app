<?php

namespace Modules\BusinessShowcase\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Contracts\View\View;
use Modules\BusinessShowcase\Services\BusinessShowcaseProjectCatalogService;

class BusinessShowcaseProjectPageController extends Controller
{
    public function __construct(private readonly BusinessShowcaseProjectCatalogService $projectCatalog) {}

    public function __invoke(string $slug): View
    {
        $project = $this->projectCatalog->details($slug);

        return view('frontend', [
            'frontendRouteSeo' => $this->projectCatalog->seo($project),
        ]);
    }
}
