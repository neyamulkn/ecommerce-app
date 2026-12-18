<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\AdjustCustomerStoreCreditRequest;
use App\Http\Resources\CustomerStoreCreditTransactionResource;
use App\Models\Customer;
use App\Services\AdminCustomerStoreCreditService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminCustomerStoreCreditController extends Controller
{
    public function __construct(private readonly AdminCustomerStoreCreditService $storeCredit) {}

    public function show(Request $request, Customer $customer): JsonResponse
    {
        $statement = $this->storeCredit->statement(
            $customer,
            $request->string('currency')->toString(),
            $request->integer('per_page', 15),
        );
        $transactions = $statement['transactions'];

        return ApiResponse::success([
            'currency' => $statement['currency'],
            'balance' => $statement['balance'],
            'transactions' => CustomerStoreCreditTransactionResource::collection($transactions->getCollection())->resolve($request),
            'meta' => ApiResponse::paginationMeta($transactions),
        ], 'Store Credit retrieved successfully.');
    }

    public function adjust(AdjustCustomerStoreCreditRequest $request, Customer $customer): JsonResponse
    {
        $transaction = $this->storeCredit->adjust($customer, $request->validated(), $request->user());

        return ApiResponse::success([
            'transaction' => (new CustomerStoreCreditTransactionResource($transaction))->resolve($request),
            'balance' => $transaction->balance_after,
            'currency' => $transaction->account->currency,
        ], 'Store Credit updated successfully.');
    }
}
