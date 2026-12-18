<?php

namespace Modules\MultiVendor\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\MultiVendor\Http\Requests\ForgotSellerPasswordRequest;
use Modules\MultiVendor\Http\Requests\ResetSellerPasswordRequest;
use Modules\MultiVendor\Services\SellerPasswordResetService;

class SellerPasswordResetController extends Controller
{
    public function forgot(ForgotSellerPasswordRequest $request, SellerPasswordResetService $passwords): JsonResponse
    {
        $passwords->requestLink($request->validated('email'));

        return ApiResponse::success(null, 'If an eligible seller account exists, a password reset link has been sent.');
    }

    public function reset(ResetSellerPasswordRequest $request, SellerPasswordResetService $passwords): JsonResponse
    {
        $passwords->reset($request->validated());

        return ApiResponse::success(null, 'Password reset. You can now sign in.');
    }
}
