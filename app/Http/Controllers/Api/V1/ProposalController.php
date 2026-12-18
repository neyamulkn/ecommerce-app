<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\CancelProposalRequest;
use App\Http\Requests\Admin\ConvertProposalRequest;
use App\Http\Requests\Admin\ConvertProposalToInvoiceRequest;
use App\Http\Requests\Admin\ExtendQuotationRequest;
use App\Http\Requests\Admin\ProposalBulkActionRequest;
use App\Http\Requests\Admin\SendProposalRequest;
use App\Http\Requests\Admin\StoreProposalRequest;
use App\Http\Requests\Admin\StoreQuotationRequest;
use App\Http\Resources\Admin\InvoiceResource;
use App\Http\Resources\Admin\ProposalListResource;
use App\Http\Resources\Admin\ProposalResource;
use App\Http\Resources\Admin\QuotationResource;
use App\Models\Proposal;
use App\Services\Proposal\ProposalItemCatalogService;
use App\Services\Proposal\ProposalManager;
use App\Support\TimezoneDateTime;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Spatie\LaravelPdf\Facades\Pdf;

class ProposalController extends Controller
{
    public function __construct(
        private readonly ProposalManager $manager,
        private readonly ProposalItemCatalogService $itemCatalog,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $this->manager->expireDueProposals();
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', Rule::in(['draft', 'sent', 'viewed', 'accepted', 'rejected', 'expired', 'cancelled', 'converted', 'superseded'])],
            'assigned_to' => ['nullable', 'integer', 'exists:users,id'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ]);
        $search = trim((string) ($filters['search'] ?? ''));
        $visibleProposals = Proposal::query()
            ->visibleTo($request->user())
            ->when($filters['assigned_to'] ?? null, fn ($query, $staffId) => $query->where('assigned_to', $staffId))
            ->when($filters['date_from'] ?? null, fn ($query, $date) => $query->where('created_at', '>=', TimezoneDateTime::startOfDay($date)))
            ->when($filters['date_to'] ?? null, fn ($query, $date) => $query->where('created_at', '<=', TimezoneDateTime::endOfDay($date)));
        $proposals = (clone $visibleProposals)
            ->with('assignee:id,name')
            ->select([
                'id', 'proposal_no', 'revision_no', 'customer_type', 'customer_id', 'assigned_to', 'billing_name', 'title',
                'currency', 'total', 'status', 'proposal_date', 'expiry_date',
                'converted_quotation_id', 'converted_invoice_id', 'deleted_at',
            ])
            ->when($search, fn ($query) => $query->where(fn ($nested) => $nested
                ->where('proposal_no', 'like', "%{$search}%")
                ->orWhere('title', 'like', "%{$search}%")
                ->orWhere('billing_name', 'like', "%{$search}%")
                ->orWhere('billing_phone', 'like', "%{$search}%")))
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->when(! ($filters['status'] ?? null), fn ($query) => $query->whereNotIn('status', ['cancelled', 'superseded']))
            ->latest('proposal_date')->latest()->paginate((int) ($filters['per_page'] ?? 15));

        return response()->json([
            'success' => true, 'message' => 'Proposals loaded successfully.',
            'data' => ProposalListResource::collection($proposals->items()),
            'stats' => (clone $visibleProposals)->whereNotIn('status', ['cancelled', 'superseded'])
                ->toBase()->selectRaw('COUNT(*) total')
                ->selectRaw("SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) draft")
                ->selectRaw("SUM(CASE WHEN status IN ('sent', 'viewed') THEN 1 ELSE 0 END) sent")
                ->selectRaw("SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) accepted")
                ->selectRaw("SUM(CASE WHEN status = 'converted' THEN 1 ELSE 0 END) converted")->first(),
            'meta' => ['current_page' => $proposals->currentPage(), 'last_page' => $proposals->lastPage(),
                'total' => $proposals->total(), 'from' => $proposals->firstItem(), 'to' => $proposals->lastItem()],
        ]);
    }

    public function show(Proposal $proposal): JsonResponse
    {
        $this->ensureAccess($proposal);

        return response()->json(['success' => true, 'message' => 'Proposal loaded successfully.',
            'data' => new ProposalResource($proposal->load(['items', 'creator:id,name', 'assignee:id,name', 'activities.user:id,name',
                'revisedFrom:id,proposal_no,revision_no,status', 'nextRevision:id,proposal_no,revision_no,status,revised_from_id']))]);
    }

    public function options(): JsonResponse
    {
        return response()->json(['success' => true, 'message' => 'Proposal options loaded successfully.',
            'data' => [
                'catalog_providers' => $this->itemCatalog->availableProviders(),
                'currency_options' => $this->manager->currencyOptions(),
                'form_defaults' => $this->manager->formDefaults(),
                'lead_source_available' => $this->manager->leadSourceAvailable(),
            ]]);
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
            'message' => 'Proposal catalog items loaded successfully.',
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

        return response()->json(['success' => true, 'message' => 'Proposal recipient loaded successfully.',
            'data' => $this->manager->recipientPrefill($data['source_type'], $data['source_id'], $request->user())]);
    }

    public function store(StoreProposalRequest $request): JsonResponse
    {
        $proposal = $this->manager->save(null, $request->validated(), $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Proposal created successfully.',
            'data' => new ProposalResource($proposal->load(['items', 'creator:id,name', 'assignee:id,name']))], 201);
    }

    public function update(StoreProposalRequest $request, Proposal $proposal): JsonResponse
    {
        $this->ensureAccess($proposal);
        $proposal = $this->manager->save($proposal, $request->validated(), $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Proposal updated successfully.',
            'data' => new ProposalResource($proposal->load(['items', 'creator:id,name', 'assignee:id,name']))]);
    }

    public function changeStatus(Request $request, Proposal $proposal): JsonResponse
    {
        $this->ensureAccess($proposal);
        $data = $request->validate(['status' => ['required', Rule::in(['sent', 'accepted', 'rejected'])]]);
        $proposal = $this->manager->changeStatus($proposal, $data['status'], $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Proposal status updated successfully.',
            'data' => new ProposalResource($proposal->load(['items', 'activities.user:id,name']))]);
    }

    public function send(SendProposalRequest $request, Proposal $proposal): JsonResponse
    {
        $this->ensureAccess($proposal);
        $proposal = $this->manager->sendByEmail($proposal, $request->validated('email'), $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Proposal emailed successfully.',
            'data' => new ProposalResource($proposal->load(['items', 'activities.user:id,name']))]);
    }

    public function extend(ExtendQuotationRequest $request, Proposal $proposal): JsonResponse
    {
        $this->ensureAccess($proposal);
        $proposal = $this->manager->extendValidity($proposal, $request->validated('expiry_date'), $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Proposal validity updated successfully.',
            'data' => new ProposalResource($proposal->load(['items', 'activities.user:id,name']))]);
    }

    public function revise(Request $request, Proposal $proposal): JsonResponse
    {
        $this->ensureAccess($proposal);
        $revision = $this->manager->createRevision($proposal, $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Proposal revision created successfully.',
            'data' => new ProposalResource($revision->load(['items', 'creator:id,name', 'assignee:id,name', 'activities.user:id,name',
                'revisedFrom:id,proposal_no,revision_no,status']))], 201);
    }

    public function cancel(CancelProposalRequest $request, Proposal $proposal): JsonResponse
    {
        $this->ensureAccess($proposal);
        $proposal = $this->manager->cancel($proposal, $request->validated('reason'), $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Proposal cancelled successfully.',
            'data' => new ProposalResource($proposal->load(['items', 'activities.user:id,name']))]);
    }

    public function convert(ConvertProposalRequest $request, Proposal $proposal): JsonResponse
    {
        $this->ensureAccess($proposal);
        $quotation = $this->manager->convertToQuotation($proposal, $request->validated(), $request->user()?->id);

        return response()->json(['success' => true, 'message' => 'Proposal converted to quotation successfully.',
            'data' => new QuotationResource($quotation->load('items'))]);
    }

    public function createQuotation(StoreQuotationRequest $request, Proposal $proposal): JsonResponse
    {
        $this->ensureAccess($proposal);
        $quotation = $this->manager->createQuotationFromProposal(
            $proposal,
            $request->validated(),
            $request->user()?->id,
        );

        return response()->json([
            'success' => true,
            'message' => 'Quotation created from proposal successfully.',
            'data' => new QuotationResource($quotation->load('items')),
        ], 201);
    }

    public function convertToInvoice(ConvertProposalToInvoiceRequest $request, Proposal $proposal): JsonResponse
    {
        $this->ensureAccess($proposal);
        $invoice = $this->manager->convertToInvoice(
            $proposal,
            $request->validated(),
            $request->user()?->id,
        );

        return response()->json([
            'success' => true,
            'message' => 'Proposal converted to invoice successfully.',
            'data' => new InvoiceResource($invoice->load('items')),
        ], 201);
    }

    public function pdf(Proposal $proposal)
    {
        $this->ensureAccess($proposal);

        return Pdf::view('pdf.proposal', ['proposal' => $proposal->load('items')])
            ->driver('dompdf')->name($proposal->proposal_no.'.pdf');
    }

    public function downloadPdf(Proposal $proposal)
    {
        $this->ensureAccess($proposal);

        return $this->pdf($proposal)->download();
    }

    public function destroy(Proposal $proposal): JsonResponse
    {
        $this->ensureAccess($proposal);
        $this->manager->deletePermanently($proposal, request()->user()?->id);

        return response()->json(['success' => true, 'message' => 'Proposal deleted successfully.']);
    }

    public function bulkAction(ProposalBulkActionRequest $request): JsonResponse
    {
        $payload = $request->validated();
        $visibleIds = Proposal::query()
            ->visibleTo($request->user())
            ->whereKey($payload['selection']['ids'])
            ->pluck('id')
            ->all();
        abort_unless(count($visibleIds) === count($payload['selection']['ids']), 404);
        $payload['selection']['ids'] = $visibleIds;

        $result = $this->manager->bulkAction($payload, $request->user()?->id);

        return response()->json([
            'success' => true,
            'message' => $this->bulkActionMessage('proposal', $result),
            'data' => $result,
        ]);
    }

    private function bulkActionMessage(string $entity, array $result): string
    {
        $verb = $result['action'] === 'delete' ? 'deleted' : 'cancelled';
        $noun = $result['processed_count'] === 1 ? $entity : "{$entity}s";
        $message = "{$result['processed_count']} {$noun} {$verb}.";

        return $result['skipped_count'] > 0
            ? "{$message} {$result['skipped_count']} ineligible selected record(s) skipped."
            : $message;
    }

    private function ensureAccess(Proposal $proposal): void
    {
        abort_unless($proposal->isVisibleTo(request()->user()), 404);
    }
}
