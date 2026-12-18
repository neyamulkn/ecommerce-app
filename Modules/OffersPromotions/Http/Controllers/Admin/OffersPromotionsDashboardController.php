<?php

namespace Modules\OffersPromotions\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

class OffersPromotionsDashboardController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Offers & Promotions module is enabled.',
            'data' => [
                'module' => 'offers-promotions',
            ],
        ]);
    }
}
