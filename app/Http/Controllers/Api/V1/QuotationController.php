<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\CancelQuotationRequest;
use App\Http\Requests\Admin\ConvertQuotationRequest;
use App\Http\Requests\Admin\ExtendQuotationRequest;
use App\Http\Requests\Admin\QuotationBulkActionRequest;
use App\Http\Requests\Admin\SendQuotationRequest;
use App\Http\Requests\Admin\StoreQuotationRequest;
use App\Http\Resources\Admin\InvoiceResource;
use App\Http\Resources\Admin\QuotationListResource;
use App\Http\Resources\Admin\QuotationResource;
use App\Models\Quotation;
use App\Services\Proposal\ProposalItemCatalogService;
use App\Services\Quotation\QuotationManager;
use App\Services\Sales\SalesRecipientResolver;
use App\Support\TimezoneDateTime;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Spatie\LaravelPdf\Facades\Pdf;

class QuotationController extends Controller
{
    public function __construct(
        private readonly QuotationManager $manager,
        private readonly ProposalItemCatalogService $itemCatalog,
        private readonly SalesRecipientResolver $recipients,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $this->manager->expireDueQuotations();

        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(['draft', 'sent', 'viewed', 'accepted', 'rejected', 'expired', 'cancelled', 'converted', 'superseded'])],
            'assigned_to' => ['nullable', 'integer', 'exists:users,id'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ]);
        $search = trim((string) ($filters['search'] ?? ''));
        $visibleQuotations = Quotation::query()
            ->visibleTo($request->user())
            ->when($filters['assigned_to'] ?? null, fn ($query, $staffId) => $query->where('assigned_to', $staffId))
            ->when($filters['date_from'] ?? null, fn ($query, $date) => $query->where('created_at', '>=', TimezoneDateTime::startOfDay($date)))
            ->when($filters['date_to'] ?? null, fn ($query, $date) => $query->where('created_at', '<=', TimezoneDateTime::endOfDay($date)));
        $quotations = (clone $visibleQuotations)
            ->with('assignee:id,name')
            ->select([
                'id', 'quotation_no', 'revision_no', 'customer_type', 'customer_id', 'assigned_to', 'billing_name', 'subject',
                'currency', 'total', 'status', 'issue_date', 'expiry_date', 'service_date',
                'converted_invoice_id', 'deleted_at',
            ])
            ->when($search, fn ($query) => $query->where(fn ($nested) => $nested
                ->where('quotation_no', 'like', "%{$search}%")
                ->orWhere('subject', 'like', "%{$search}%")
                ->orWhere('billing_name', 'like', "%{$search}%")
                ->orWhere('billing_phone', 'like', "%{$search}%")))
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when(! ($filters['status'] ?? null), fn ($query) => $query->whereNotIn('status', ['cancelled', 'superseded']))
            ->latest('issue_date')->latest()->paginate((int) ($filters['per_page'] ?? 15));

        return response()->json([
            'success' => true, 'message' => 'Quotations loaded successfully.',
            'data' => QuotationListResource::collection($quotations->items()),
            'stats' => (clone $visibleQuotations)->whereNotIn('status', ['cancelled', 'superseded'])->selectRaw('COUNT(*) total')
                ->selectRaw("SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) draft")
                ->selectRaw("SUM(CASE WHEN status IN ('sent', 'viewed') THEN 1 ELSE 0 END) sent")
                ->selectRaw("SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) accepted")
                ->selectRaw("SUM(CASE WHEN status = 'converted' THEN 1 ELSE 0 END) converted")->toBase()->first(),
            'meta' => ['current_page' => $quotations->currentPage(), 'last_page' => $quotations->lastPage(),
                'total' => $quotations->total(), 'from' => $quotations->firstItem(), 'to' => $quotations->lastItem()],
        ]);
    }

    public function show(Quotation $quotation): JsonResponse
    {
        $this->ensureAccess($quotation);

        return response()->json(['success' => true, 'message' => 'Quotation loaded successfully.',
            'data' => new QuotationResource($quotation->load(['items', 'creator:id,name', 'assignee:id,name', 'activities.user:id,name', 'revisedFrom:id,quotation_no,revision_no,status', 'nextRevision:id,quotation_no,revision_no,status,revised_from_id']))]);
    }

    public function options(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => 'Quotation options loaded successfully.',
            'data' => [
                'catalog_providers' => $this->itemCatalog->availableProviders(),
                'currency_options' => $this->manager->currencyOptions(),
                'form_defaults' => $this->manager->formDefaults(),
                'lead_source_available' => $this->recipients->leadSourceAvailable(),
            ],
        ]);
    }

    public function catalogItems(Request $request): JsonResponse
    {
        $data = $request->validate([
            'module_key' => ['nullable', 'string', 'max:100'],
            'lead_id' => ['nullable', 'integer'],
            'search' => ['nullable', 'string', 'max:100'],
            'selected_id' => ['nullable', 'integer'],
            'limit' => ['nullable', 'integer', 'min:5', 'max:50'],
        ]);

        $moduleKey = $data['module_key'] ?? $this->itemCatalog->contextModuleKey($data['lead_id'] ?? null);

        return response()->json([
            'success' => true,
            'message' => 'Quotation catalog items loaded successfully.',
            'data' => $this->itemCatalog->options(
                $moduleKey,
                $data['search'] ?? null,
                $data['selected_id'] ?? null,
                (int) ($data['limit'] ?? 30),
            ),
            'meta' => ['module_key' => $moduleKey],
        ]);
    }

    public function prefill(Request $request): JsonResponse
    {
        $data = $request->validate([
            'source_type' => ['required', Rule::in(['customer', 'lead'])],
            'source_id' => ['required', 'integer'],
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Quotation recipient loaded successfully.',
            'data' => $this->recipients->resolve($data['source_type'], $data['source_id'], $request->user()),
        ]);
    }

    public function store(StoreQuotationRequest $request): JsonResponse
    {
        $quotation = $this->manager->save(null, $request->validated(), $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Quotation created successfully.',
            'data' => new QuotationResource($quotation->load(['items', 'creator:id,name', 'assignee:id,name']))], 201);
    }

    public function update(StoreQuotationRequest $request, Quotation $quotation): JsonResponse
    {
        $this->ensureAccess($quotation);
        $quotation = $this->manager->save($quotation, $request->validated(), $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Quotation updated successfully.',
            'data' => new QuotationResource($quotation->load(['items', 'creator:id,name', 'assignee:id,name']))]);
    }

    public function changeStatus(Request $request, Quotation $quotation): JsonResponse
    {
        $this->ensureAccess($quotation);
        $data = $request->validate(['status' => ['required', Rule::in(['sent', 'accepted', 'rejected'])]]);
        $quotation = $this->manager->changeStatus($quotation, $data['status'], $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Quotation status updated successfully.',
            'data' => new QuotationResource($quotation->load(['items', 'activities.user:id,name']))]);
    }

    public function send(SendQuotationRequest $request, Quotation $quotation): JsonResponse
    {
        $this->ensureAccess($quotation);
        $quotation = $this->manager->sendByEmail($quotation, $request->validated('email'), $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Quotation emailed successfully.',
            'data' => new QuotationResource($quotation->load(['items', 'activities.user:id,name']))]);
    }

    public function extend(ExtendQuotationRequest $request, Quotation $quotation): JsonResponse
    {
        $this->ensureAccess($quotation);
        $quotation = $this->manager->extendValidity($quotation, $request->validated('expiry_date'), $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Quotation validity extended successfully.',
            'data' => new QuotationResource($quotation->load(['items', 'activities.user:id,name']))]);
    }

    public function convert(ConvertQuotationRequest $request, Quotation $quotation): JsonResponse
    {
        $this->ensureAccess($quotation);
        $invoice = $this->manager->convertToInvoice($quotation, $request->validated(), $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Quotation converted to invoice successfully.',
            'data' => new InvoiceResource($invoice->load('items'))]);
    }

    public function revise(Request $request, Quotation $quotation): JsonResponse
    {
        $this->ensureAccess($quotation);
        $revision = $this->manager->createRevision($quotation, $request->user()?->id);

        return response()->json([
            'success' => true,
            'message' => 'Quotation revision created successfully.',
            'data' => new QuotationResource($revision->load(['items', 'creator:id,name', 'assignee:id,name', 'activities.user:id,name', 'revisedFrom:id,quotation_no,revision_no,status'])),
        ], 201);
    }

    public function cancel(CancelQuotationRequest $request, Quotation $quotation): JsonResponse
    {
        $this->ensureAccess($quotation);
        $quotation = $this->manager->cancel($quotation, $request->validated('reason'), $request->user()?->id);

        return response()->json([
            'success' => true,
            'message' => 'Quotation cancelled successfully.',
            'data' => new QuotationResource($quotation->load(['items', 'activities.user:id,name'])),
        ]);
    }

    public function pdf(Quotation $quotation)
    {
        $this->ensureAccess($quotation);

        return Pdf::view('pdf.quotation', [
            'quotation' => $quotation->load('items'),
        ])->driver('dompdf')->name($quotation->quotation_no.'.pdf');
    }

    public function downloadPdf(Quotation $quotation)
    {
        $this->ensureAccess($quotation);

        return $this->pdf($quotation)->download();
    }

    public function destroy(Quotation $quotation): JsonResponse
    {
        $this->ensureAccess($quotation);
        $this->manager->deletePermanently($quotation, request()->user()?->id);

        return response()->json(['success' => true, 'message' => 'Quotation deleted successfully.']);
    }

    public function bulkAction(QuotationBulkActionRequest $request): JsonResponse
    {
        $payload = $request->validated();
        $visibleIds = Quotation::query()
            ->visibleTo($request->user())
            ->whereKey($payload['selection']['ids'])
            ->pluck('id')
            ->all();
        abort_unless(count($visibleIds) === count($payload['selection']['ids']), 404);
        $payload['selection']['ids'] = $visibleIds;

        $result = $this->manager->bulkAction($payload, $request->user()?->id);
        $verb = $result['action'] === 'delete' ? 'deleted' : 'cancelled';
        $noun = $result['processed_count'] === 1 ? 'quotation' : 'quotations';
        $message = "{$result['processed_count']} {$noun} {$verb}.";

        if ($result['skipped_count'] > 0) {
            $message .= " {$result['skipped_count']} ineligible selected record(s) skipped.";
        }

        return response()->json(['success' => true, 'message' => $message, 'data' => $result]);
    }

    private function ensureAccess(Quotation $quotation): void
    {
        abort_unless($quotation->isVisibleTo(request()->user()), 404);
    }
}
