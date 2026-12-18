<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\CustomerStoreCreditTransactionResource;
use App\Models\CustomerStoreCreditAccount;
use App\Services\CurrencyService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CustomerStoreCreditController extends Controller
{
    public function __construct(private readonly CurrencyService $currencies) {}

    public function show(Request $request): JsonResponse
    {
        $customer = $request->user()->customer;
        abort_unless($customer, 404, 'Customer profile not found.');

        $currency = $this->currencies->resolveCode($request->string('currency')->toString());
        $account = CustomerStoreCreditAccount::query()
            ->where('customer_id', $customer->id)
            ->where('currency', $currency)
            ->first();
        $transactions = $account
            ? $account->transactions()->paginate(min(50, max(10, $request->integer('per_page', 15))))
            : null;

        return ApiResponse::success([
            'currency' => $currency,
            'balance' => number_format((float) ($account?->balance ?? 0), 2, '.', ''),
            'transactions' => $transactions
                ? CustomerStoreCreditTransactionResource::collection($transactions->getCollection())->resolve($request)
                : [],
            'meta' => $transactions ? ApiResponse::paginationMeta($transactions) : [
                'current_page' => 1,
                'last_page' => 1,
                'per_page' => 15,
                'total' => 0,
            ],
        ], 'Store Credit retrieved successfully.');
    }
}
