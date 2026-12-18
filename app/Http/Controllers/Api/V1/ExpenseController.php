<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\CheckExpenseDuplicateRequest;
use App\Http\Requests\Admin\BillExpenseRequest;
use App\Http\Requests\Admin\ExpenseSourceContextRequest;
use App\Http\Requests\Admin\ModuleRecordOptionsRequest;
use App\Http\Requests\Admin\ExpenseBulkActionRequest;
use App\Http\Requests\Admin\StoreExpensePaymentRequest;
use App\Http\Requests\Admin\StoreExpenseRequest;
use App\Http\Resources\Admin\ExpenseResource;
use App\Http\Resources\Admin\PaymentTransactionResource;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Invoice;
use App\Models\User;
use App\Services\Expense\ExpenseManager;
use App\Services\Expense\ExpenseBillingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Modules\Ecommerce\Models\EcommerceOrder;

class ExpenseController extends Controller
{
    private const DETAIL_RELATIONS = ['source', 'billedItem.invoice:id,invoice_no,status', 'supplier:id,supplier_no,name,type', 'creator:id,name', 'approver:id,name', 'items.category', 'payments.receiver:id,name', 'payments.attachments.media', 'attachments.media'];

    public function __construct(private readonly ExpenseManager $manager, private readonly ExpenseBillingService $billing) {}

    public function sourceContext(ExpenseSourceContextRequest $request): JsonResponse
    {
        return response()->json(['success' => true, 'message' => 'Expense customer loaded successfully.', 'data' => $this->manager->sourceContext($request->validated())]);
    }

    public function invoiceOptions(ModuleRecordOptionsRequest $request, Expense $expense): JsonResponse
    {
        abort_unless($request->user()?->hasPermission('invoices-edit'), 403);
        $query = $this->billing->draftInvoices($expense, $request->user());
        $search = trim((string) $request->validated('search'));
        $query->when($search, fn ($q) => $q->where('invoice_no', 'like', "%{$search}%"));
        $query->when($request->validated('selected_id'), fn ($q, $id) => $q->whereKey($id));
        return response()->json(['success' => true, 'message' => 'Draft invoices loaded successfully.', 'data' => $query->latest('id')->limit(20)->get(['id', 'invoice_no'])->map(fn ($invoice) => ['value' => (string) $invoice->id, 'label' => $invoice->invoice_no])]);
    }

    public function bill(BillExpenseRequest $request, Expense $expense): JsonResponse
    {
        $invoice = $this->billing->addToInvoice($expense, $request->validated('invoice_id'), $request->user());
        return response()->json(['success' => true, 'data' => ['id' => $invoice->id, 'invoice_no' => $invoice->invoice_no, 'status' => $invoice->status], 'message' => 'Expense added to invoice.']);
    }

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:255'], 'module_key' => ['nullable', 'string', 'max:50'],
            'source_type' => ['nullable', 'string', 'max:50'], 'source_id' => ['nullable', 'integer'], 'category_id' => ['nullable', 'integer'],
            'related_invoice_id' => ['nullable', 'integer', 'min:1'],
            'payment_status' => ['nullable', Rule::in(['unpaid', 'partially_paid', 'paid', 'refunded', 'overdue'])],
            'status' => ['nullable', Rule::in(['draft', 'approved', 'cancelled', 'void'])],
            'created_by' => ['nullable', 'integer'], 'date_from' => ['nullable', 'date'], 'date_to' => ['nullable', 'date'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'], 'page' => ['nullable', 'integer', 'min:1'],
            'include_summary' => ['nullable', 'boolean'],
        ]);
        $includeSummary = (bool) ($filters['include_summary'] ?? true);
        $relatedInvoice = isset($filters['related_invoice_id'])
            ? Invoice::query()->visibleTo($request->user())->findOrFail($filters['related_invoice_id'])
            : null;

        $query = Expense::query()->with([
            'billedItem.invoice:id,invoice_no,status',
            'source',
            'supplier:id,supplier_no,name,type',
            'creator:id,name',
            'items.category:id,name',
        ])->withCount([
            'payments',
            'payments as completed_payments_count' => fn ($query) => $query->where('status', 'completed'),
        ]);
        if ($relatedInvoice) {
            $query->where(fn ($query) => $query
                ->where(fn ($source) => $source->where('source_type', $relatedInvoice->getMorphClass())->where('source_id', $relatedInvoice->id))
                ->orWhereHas('billedItem', fn ($item) => $item->where('invoice_id', $relatedInvoice->id)));
        }
        $query->when($filters['search'] ?? null, fn ($query, string $search) => $query->where(fn ($query) => $query
            ->where('expense_no', 'like', "%{$search}%")->orWhere('supplier_name', 'like', "%{$search}%")
            ->orWhere('paid_to', 'like', "%{$search}%")->orWhere('reference_no', 'like', "%{$search}%")
            ->orWhereHasMorph('source', [EcommerceOrder::class], fn ($query) => $query->where('order_number', 'like', "%{$search}%"))))
            ->when($filters['module_key'] ?? null, fn ($query, string $value) => $query->where('module_key', $value))
            ->when($filters['source_id'] ?? null, fn ($query, int $value) => $query->where('source_id', $value))
            ->when($filters['source_type'] ?? null, fn ($query, string $value) => $query->where('source_type', $value))
            ->when($filters['category_id'] ?? null, fn ($query, int $value) => $query->whereHas('items', fn ($query) => $query->where('category_id', $value)))
            ->when($filters['payment_status'] ?? null, function ($query, string $value): void {
                $value === 'overdue'
                    ? $query->where('status', 'approved')->where('due_amount', '>', 0)->whereDate('due_date', '<', today())
                    : $query->where('payment_status', $value);
            })
            ->when($filters['status'] ?? null, fn ($query, string $value) => $query->where('status', $value))
            ->when($filters['created_by'] ?? null, fn ($query, int $value) => $query->where('created_by', $value))
            ->when($filters['date_from'] ?? null, fn ($query, string $value) => $query->where('expense_date', '>=', $value))
            ->when($filters['date_to'] ?? null, fn ($query, string $value) => $query->where('expense_date', '<=', $value));

        $expenses = $query->latest('expense_date')->latest()->paginate((int) ($filters['per_page'] ?? 20));

        return response()->json(['success' => true, 'message' => 'Expenses loaded successfully.', 'data' => ExpenseResource::collection($expenses->items()),
            ...($includeSummary ? ['stats' => $this->statsData(), 'categories' => $this->categoryOptions(), 'creators' => $this->creatorOptions()] : []),
            'meta' => ['current_page' => $expenses->currentPage(), 'last_page' => $expenses->lastPage(), 'total' => $expenses->total(), 'from' => $expenses->firstItem(), 'to' => $expenses->lastItem()]]);
    }

    public function show(Expense $expense): JsonResponse
    {
        return response()->json(['success' => true, 'message' => 'Expense loaded successfully.', 'data' => new ExpenseResource($expense->load(self::DETAIL_RELATIONS))]);
    }

    public function store(StoreExpenseRequest $request): JsonResponse
    {
        $expense = $this->manager->create($request->validated(), $request->file('attachments', []), $request->file('payment_attachment'), $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Expense created successfully.', 'data' => new ExpenseResource($expense->load(self::DETAIL_RELATIONS))], 201);
    }

    public function duplicateCheck(CheckExpenseDuplicateRequest $request): JsonResponse
    {
        $expense = $this->manager->findPossibleDuplicate($request->validated());

        return response()->json([
            'success' => true,
            'message' => $expense ? 'A possible duplicate expense was found.' : 'No duplicate expense was found.',
            'data' => $expense ? new ExpenseResource($expense) : null,
        ]);
    }

    public function update(StoreExpenseRequest $request, Expense $expense): JsonResponse
    {
        $expense = $this->manager->update($expense, $request->validated(), $request->file('attachments', []), $request->file('payment_attachment'), $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Expense updated successfully.', 'data' => new ExpenseResource($expense->load(self::DETAIL_RELATIONS))]);
    }

    public function approve(Request $request, Expense $expense): JsonResponse
    {
        $expense = $this->manager->approve($expense, $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Expense approved successfully.', 'data' => new ExpenseResource($expense)]);
    }

    public function cancel(Request $request, Expense $expense): JsonResponse
    {
        $expense = $this->manager->cancel($expense, $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Expense cancelled successfully.', 'data' => new ExpenseResource($expense)]);
    }

    public function destroy(Expense $expense): JsonResponse
    {
        $this->manager->deleteWhenEligible($expense);

        return response()->json(['success' => true, 'message' => 'Expense deleted successfully.']);
    }

    public function bulkAction(ExpenseBulkActionRequest $request): JsonResponse
    {
        $result = $this->manager->bulkAction($request->validated(), $request->user()?->id);
        $verb = ['approve' => 'approved', 'cancel' => 'cancelled', 'delete' => 'deleted'][$result['action']];
        $noun = $result['processed_count'] === 1 ? 'expense' : 'expenses';
        $message = "{$result['processed_count']} {$noun} {$verb}.";

        if ($result['skipped_count'] > 0) {
            $message .= " {$result['skipped_count']} ineligible selected record(s) skipped.";
        }

        return response()->json(['success' => true, 'message' => $message, 'data' => $result]);
    }

    public function payment(StoreExpensePaymentRequest $request, Expense $expense): JsonResponse
    {
        $payment = DB::transaction(fn () => $this->manager->recordPayment($expense, $request->validated(), $request->file('attachment'), $request->user()?->id));

        return response()->json(['success' => true, 'message' => 'Expense payment recorded successfully.', 'data' => new PaymentTransactionResource($payment->load(['receiver:id,name', 'attachments.media']))], 201);
    }

    public function options(Request $request): JsonResponse
    {
        $module = $request->validate(['module_key' => ['nullable', 'string', 'max:50']])['module_key'] ?? null;
        $categories = ExpenseCategory::query()->where('is_active', true)
            ->when($module, fn ($query) => $query->where(fn ($query) => $query->whereNull('applicable_modules')->orWhereJsonLength('applicable_modules', 0)->orWhereJsonContains('applicable_modules', $module)))
            ->orderBy('is_other')
            ->orderBy('name')
            ->get();
        $recentPayees = Expense::query()
            ->whereNotNull('paid_to')
            ->where('paid_to', '<>', '')
            ->when($module && $module !== 'general', fn ($query) => $query->where('module_key', $module))
            ->select('paid_to')
            ->selectRaw('MAX(id) as latest_id')
            ->groupBy('paid_to')
            ->orderByDesc('latest_id')
            ->limit(6)
            ->pluck('paid_to')
            ->values();

        return response()->json(['success' => true, 'message' => 'Expense options loaded successfully.', 'data' => ['categories' => $categories->map(fn ($category) => [
            'value' => (string) $category->id, 'label' => $category->is_other ? 'Other' : $category->name, 'requires_source' => $category->requires_source,
            'is_quick' => $category->is_quick, 'is_other' => $category->is_other,
        ])->values(), 'recent_payees' => $recentPayees, 'form_defaults' => $this->manager->formDefaults()]]);
    }

    private function statsData(): array
    {
        $stats = Expense::query()->selectRaw('COUNT(*) total_count')->selectRaw("SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) draft_count")
            ->selectRaw("COALESCE(SUM(CASE WHEN status = 'approved' THEN total_amount ELSE 0 END),0) approved_total")
            ->selectRaw("COALESCE(SUM(CASE WHEN status = 'approved' THEN paid_amount ELSE 0 END),0) paid_total")
            ->selectRaw("COALESCE(SUM(CASE WHEN status = 'approved' THEN due_amount ELSE 0 END),0) due_total")->first();

        return ['total_count' => (int) $stats->total_count, 'draft_count' => (int) $stats->draft_count, 'approved_total' => (float) $stats->approved_total, 'paid_total' => (float) $stats->paid_total, 'due_total' => (float) $stats->due_total];
    }

    private function categoryOptions(): array
    {
        return ExpenseCategory::query()->orderBy('name')->get(['id', 'name'])->map(fn ($row) => ['value' => (string) $row->id, 'label' => $row->name])->all();
    }

    private function creatorOptions(): array
    {
        return User::query()->whereIn('id', Expense::query()->select('created_by')->whereNotNull('created_by')->distinct())->orderBy('name')->get(['id', 'name'])->map(fn ($row) => ['value' => (string) $row->id, 'label' => $row->name])->all();
    }
}
