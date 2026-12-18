<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\SupplierBulkActionRequest;
use App\Http\Requests\Admin\SupplierDetailsRequest;
use App\Http\Requests\Admin\SupplierRequest;
use App\Http\Requests\Admin\SupplierTypeRequest;
use App\Http\Resources\Admin\ExpenseResource;
use App\Http\Resources\Admin\PaymentTransactionResource;
use App\Http\Resources\Admin\SupplierResource;
use App\Models\SettingOption;
use App\Models\Supplier;
use App\Services\CurrencyService;
use App\Services\SupplierService;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class SupplierController extends Controller
{
    public function __construct(
        private readonly SupplierService $suppliers,
        private readonly CurrencyService $currencies,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:190'],
            'type' => ['nullable', 'string', 'max:50'],
            'status' => ['nullable', Rule::in(['active', 'inactive'])],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);
        $rows = $this->suppliers->list($filters);

        return response()->json([
            'success' => true,
            'message' => 'Suppliers loaded successfully.',
            'data' => SupplierResource::collection($rows->items()),
            'meta' => [
                'current_page' => $rows->currentPage(), 'last_page' => $rows->lastPage(),
                'total' => $rows->total(), 'from' => $rows->firstItem(), 'to' => $rows->lastItem(),
            ],
        ]);
    }

    public function options(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Supplier options loaded successfully.',
            'data' => $this->suppliers->options(),
        ]);
    }

    public function types(Request $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Supplier types loaded successfully.',
            'data' => [
                'items' => $this->suppliers->typeOptions($request->boolean('active_only')),
            ],
        ]);
    }

    public function storeType(SupplierTypeRequest $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Supplier type added successfully.',
            'data' => $this->suppliers->createType($request->validated(), $request->user()?->id),
        ], 201);
    }

    public function updateType(
        SupplierTypeRequest $request,
        SettingOption $supplierType,
    ): JsonResponse {
        return response()->json([
            'success' => true,
            'message' => 'Supplier type updated successfully.',
            'data' => $this->suppliers->updateType($supplierType, $request->validated(), $request->user()?->id),
        ]);
    }

    public function destroyType(SettingOption $supplierType): JsonResponse
    {
        $this->suppliers->deleteType($supplierType);

        return response()->json([
            'success' => true,
            'message' => 'Supplier type deleted successfully.',
        ]);
    }

    public function show(SupplierDetailsRequest $request, Supplier $supplier): JsonResponse
    {
        $details = $this->suppliers->details($supplier, $request->validated());
        $includeProfile = $details['supplier'] !== null;
        $includeExpenses = $details['expenses'] !== null;
        $includePayments = $details['payments'] !== null;

        return response()->json([
            'success' => true,
            'message' => 'Supplier details loaded successfully.',
            'data' => [
                ...($includeProfile ? [
                    'supplier' => new SupplierResource($details['supplier']),
                    'balances' => $details['balances'],
                ] : []),
                ...($includeExpenses ? [
                    'expenses' => ExpenseResource::collection($details['expenses']->items()),
                    'expense_meta' => $this->paginationMeta($details['expenses']),
                ] : []),
                ...($includePayments ? [
                    'payments' => PaymentTransactionResource::collection($details['payments']->items()),
                    'payment_meta' => $this->paginationMeta($details['payments']),
                ] : []),
            ],
        ]);
    }

    public function store(SupplierRequest $request): JsonResponse
    {
        $supplier = $this->suppliers->create($request->validated(), $request->user()?->id);

        return response()->json([
            'success' => true,
            'message' => 'Supplier created successfully.',
            'data' => new SupplierResource($supplier),
        ], 201);
    }

    public function update(SupplierRequest $request, Supplier $supplier): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Supplier updated successfully.',
            'data' => new SupplierResource($this->suppliers->update($supplier, $request->validated())),
        ]);
    }

    public function destroy(Supplier $supplier): JsonResponse
    {
        $this->suppliers->delete($supplier);

        return response()->json(['success' => true, 'message' => 'Supplier deleted successfully.']);
    }

    public function bulkAction(SupplierBulkActionRequest $request): JsonResponse
    {
        $result = $this->suppliers->bulkAction($request->validated());
        $verb = $result['action'] === 'delete' ? 'deleted' : 'updated';
        $noun = $result['processed_count'] === 1 ? 'supplier' : 'suppliers';
        $message = "{$result['processed_count']} {$noun} {$verb}.";

        if ($result['skipped_count'] > 0) {
            $message .= " {$result['skipped_count']} supplier(s) with existing expenses skipped.";
        }

        return response()->json(['success' => true, 'message' => $message, 'data' => $result]);
    }

    public function payables(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:190'],
            'supplier_id' => ['nullable', 'integer', 'exists:suppliers,id'],
            'status' => ['nullable', Rule::in(['unpaid', 'partially_paid', 'paid', 'overdue'])],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
            'include_stats' => ['nullable', 'boolean'],
            'include_options' => ['nullable', 'boolean'],
        ]);
        $filters['currency'] = $this->currencies->defaultCode();
        $rows = $this->suppliers->payables($filters);

        return response()->json([
            'success' => true,
            'message' => 'Supplier payables loaded successfully.',
            'data' => ExpenseResource::collection($rows->items()),
            ...($request->boolean('include_stats', true) ? [
                'stats' => $this->suppliers->payableStats($filters['currency']),
            ] : []),
            ...($request->boolean('include_options', true) ? [
                'suppliers' => $this->suppliers->options(),
            ] : []),
            'meta' => [
                'current_page' => $rows->currentPage(), 'last_page' => $rows->lastPage(),
                'total' => $rows->total(), 'from' => $rows->firstItem(), 'to' => $rows->lastItem(),
            ],
        ]);
    }

    private function paginationMeta(LengthAwarePaginator $rows): array
    {
        return [
            'current_page' => $rows->currentPage(),
            'last_page' => $rows->lastPage(),
            'per_page' => $rows->perPage(),
            'total' => $rows->total(),
            'from' => $rows->firstItem(),
            'to' => $rows->lastItem(),
        ];
    }
}
