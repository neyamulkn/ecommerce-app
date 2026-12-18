<?php

namespace Modules\BusinessShowcase\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Category;
use Illuminate\Http\JsonResponse;
use Modules\BusinessShowcase\Models\BusinessShowcaseBrand;
use Modules\BusinessShowcase\Models\BusinessShowcaseEntry;
use Modules\BusinessShowcase\Models\BusinessShowcaseProduct;

class BusinessShowcaseDashboardController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Business Showcase module is enabled.',
            'data' => [
                'module' => 'business-showcase',
                'products' => BusinessShowcaseProduct::count(),
                'published_products' => BusinessShowcaseProduct::where('status', 'published')->count(),
                'featured_products' => BusinessShowcaseProduct::where('is_featured', true)->count(),
                'categories' => Category::where('module_key', 'business-showcase')->count(),
                'brands' => BusinessShowcaseBrand::count(),
                'services' => BusinessShowcaseEntry::ofType('services')->count(),
                'projects' => BusinessShowcaseEntry::ofType('projects')->count(),
                'clients' => BusinessShowcaseEntry::ofType('clients')->count(),
            ],
        ]);
    }
}
