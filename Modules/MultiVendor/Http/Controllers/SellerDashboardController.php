<?php

namespace Modules\MultiVendor\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\MultiVendor\Services\SellerDashboardService;
use Modules\MultiVendor\Services\SellerPortalAccountService;

class SellerDashboardController extends Controller
{
    public function __construct(
        private readonly SellerPortalAccountService $accounts,
        private readonly SellerDashboardService $dashboard,
    ) {}

    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user('seller');
        $seller = $this->accounts->activeSeller($user);

        return ApiResponse::success($this->dashboard->summary($seller, $user), 'Dashboard loaded.');
    }
}
