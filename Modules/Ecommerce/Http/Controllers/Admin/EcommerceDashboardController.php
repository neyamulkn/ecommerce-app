<?php

namespace Modules\Ecommerce\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

class EcommerceDashboardController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Ecommerce module is enabled.',
            'data' => [
                'module' => 'ecommerce',
            ],
        ]);
    }
}