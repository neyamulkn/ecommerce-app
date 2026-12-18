<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\PaymentMethodRequest;
use App\Http\Requests\Admin\PaymentMethodOrderRequest;
use App\Http\Resources\Admin\PaymentMethodResource;
use App\Models\PaymentMethod;
use App\Services\PaymentMethodService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PaymentMethodController extends Controller
{
    public function __construct(private readonly PaymentMethodService $paymentMethods) {}

    public function index(Request $request): JsonResponse
    {
        $this->authorizeAction($request, 'view');

        $methods = $this->paymentMethods->list(
            $request->filled('usage') ? (string) $request->query('usage') : null,
            $request->boolean('active_only'),
        );

        return ApiResponse::success([
            'items' => PaymentMethodResource::collection($methods)->resolve($request),
        ]);
    }

    public function options(Request $request): JsonResponse
    {
        $methods = $this->paymentMethods->list(
            $request->filled('usage') ? (string) $request->query('usage') : null,
            true,
        );

        return ApiResponse::success([
            'items' => PaymentMethodResource::collection($methods)->resolve($request),
        ]);
    }

    public function store(PaymentMethodRequest $request): JsonResponse
    {
        $this->authorizeAction($request, 'edit');

        return ApiResponse::success(
            (new PaymentMethodResource($this->paymentMethods->create($request->validated(), $request->user()?->id)))->resolve($request),
            'Payment method added.',
            201,
        );
    }

    public function update(PaymentMethodRequest $request, PaymentMethod $paymentMethod): JsonResponse
    {
        $this->authorizeAction($request, 'edit');

        return ApiResponse::success(
            (new PaymentMethodResource($this->paymentMethods->update($paymentMethod, $request->validated(), $request->user()?->id)))->resolve($request),
            'Payment method updated.',
        );
    }

    public function destroy(Request $request, PaymentMethod $paymentMethod): JsonResponse
    {
        $this->authorizeAction($request, 'edit');
        $this->paymentMethods->delete($paymentMethod);

        return ApiResponse::success(message: 'Payment method deleted.');
    }

    public function reorder(PaymentMethodOrderRequest $request): JsonResponse
    {
        $this->authorizeAction($request, 'edit');
        $this->paymentMethods->reorder($request->validated('items'), $request->user()?->id);

        return ApiResponse::success(message: 'Payment method order updated.');
    }

    private function authorizeAction(Request $request, string $action): void
    {
        $permission = $action === 'edit' ? 'settings-edit' : 'settings';

        if (! $request->user()?->hasPermission($permission)
            && ($action !== 'view' || ! $request->user()?->hasPermission('settings-edit'))) {
            abort(403, 'You do not have permission to manage payment methods.');
        }
    }
}
