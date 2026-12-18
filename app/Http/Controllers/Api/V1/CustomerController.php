<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\CustomerBulkActionRequest;
use App\Http\Requests\Admin\CustomerExportRequest;
use App\Http\Requests\Admin\CustomerFinanceRequest;
use App\Http\Requests\Admin\CustomerImportPreviewRequest;
use App\Http\Requests\Admin\CustomerImportRequest;
use App\Http\Requests\Admin\CustomerImportTemplateRequest;
use App\Http\Requests\Admin\CustomerPaymentsRequest;
use App\Http\Requests\Admin\StoreCustomerDocumentsRequest;
use App\Http\Resources\Admin\PaymentTransactionResource;
use App\Http\Resources\Admin\ExpenseResource;
use App\Http\Resources\Admin\InvoiceResource;
use App\Http\Resources\Admin\ProposalListResource;
use App\Http\Resources\Admin\QuotationListResource;
use App\Models\Attachment;
use Modules\Ecommerce\Models\EcommerceOrder;
use App\Models\Customer;
use App\Models\ImportExportOperation;
use App\Models\Proposal;
use App\Models\Quotation;
use App\Services\CustomerImportExportService;
use App\Services\CustomerPortalService;
use App\Services\CustomerService;
use App\Services\ImportExport\ImportExportProcessingManager;
use App\Support\ApiResponse;
use App\Support\MediaStorage;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\HeaderUtils;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class CustomerController extends Controller
{
    public function __construct(
        private readonly CustomerService $customers,
        private readonly CustomerPortalService $customerPortal,
        private readonly CustomerImportExportService $customerImportExport,
        private readonly ImportExportProcessingManager $importExportProcessing,
    ) {}

    public function stats(Request $request): JsonResponse
    {
        return response()->json($this->customers->stats($request->user()));
    }

    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'assigned_to' => ['nullable', 'integer', 'exists:users,id'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
        ]);

        $customers = $this->customers->paginate($request->only([
            'search',
            'status',
            'customer_type',
            'priority',
            'assigned_to',
            'order_activity',
            'quick_view',
            'date_from',
            'date_to',
            'per_page',
        ]), $request->user());

        return response()->json($customers);
    }

    public function importExportMeta(): JsonResponse
    {
        return ApiResponse::success($this->customerImportExport->metadata());
    }

    public function importTemplate(CustomerImportTemplateRequest $request): BinaryFileResponse
    {
        return $this->customerImportExport->template($request->validated('columns', []));
    }

    public function previewImport(CustomerImportPreviewRequest $request): JsonResponse
    {
        return ApiResponse::success($this->customerImportExport->preview(
            $request->file('file'),
            $request->validated('mapping', []),
        ));
    }

    public function importCustomers(CustomerImportRequest $request): JsonResponse
    {
        $file = $request->file('file');
        $operation = ImportExportOperation::query()->create([
            'resource' => 'customers',
            'type' => 'import',
            'status' => ImportExportOperation::STATUS_PREPARING,
            'original_filename' => $file->getClientOriginalName(),
            'input_path' => $file->store('imports/customers', (string) config('import-export.storage_disk', 'local')),
            'options' => [
                'duplicate_strategy' => $request->string('duplicate_strategy')->toString(),
                'mapping' => $request->validated('mapping', []),
            ],
            'created_by' => $request->user()?->id,
        ]);

        try {
            $preview = $this->customerImportExport->prepareOperation(
                $operation,
                $file,
                $request->validated('mapping', []),
            );

            if ($preview['mapping_required']) {
                Storage::disk((string) config('import-export.storage_disk', 'local'))->delete($operation->input_path);
                $operation->delete();

                return ApiResponse::success([
                    ...$preview,
                    'requires_mapping' => true,
                ], 'Match the required columns to continue.');
            }

            $operation->update(['status' => ImportExportOperation::STATUS_AWAITING_CONFIRMATION]);

            return ApiResponse::success([
                ...$this->operationData($operation->refresh()),
                ...$preview,
                'requires_confirmation' => true,
                'duplicate_strategy' => $request->string('duplicate_strategy')->toString(),
            ], 'Review the import before saving customers.');
        } catch (\Throwable $exception) {
            if ($operation->input_path) {
                Storage::disk((string) config('import-export.storage_disk', 'local'))->delete($operation->input_path);
            }
            Storage::disk((string) config('import-export.storage_disk', 'local'))->deleteDirectory("imports/customers/staged/{$operation->id}");
            Storage::disk((string) config('import-export.storage_disk', 'local'))->delete([
                "imports/customers/reports/{$operation->id}-problems.csv",
                "imports/customers/reports/{$operation->id}-skipped.csv",
            ]);
            $operation->delete();

            throw $exception;
        }
    }

    public function confirmCustomerImport(Request $request, ImportExportOperation $operation): JsonResponse
    {
        $this->ensureOperationAccess($request, $operation);
        abort_unless(
            $operation->type === 'import'
                && $operation->status === ImportExportOperation::STATUS_AWAITING_CONFIRMATION,
            409,
        );

        return ApiResponse::success(
            $this->operationData($this->importExportProcessing->startCustomerImport($operation)),
            'Customer import started.',
            202,
        );
    }

    public function processCustomerImportBatch(Request $request, ImportExportOperation $operation): JsonResponse
    {
        $this->ensureOperationAccess($request, $operation);
        abort_unless(
            $operation->type === 'import'
                && $operation->processing_driver === 'browser'
                && $operation->status === ImportExportOperation::STATUS_PROCESSING,
            409,
        );

        return ApiResponse::success(
            $this->operationData($this->customerImportExport->processOperationBatch($operation->id)),
        );
    }

    public function continueCustomerImportInBrowser(Request $request, ImportExportOperation $operation): JsonResponse
    {
        $this->ensureOperationAccess($request, $operation);
        abort_unless(
            $operation->type === 'import'
                && $operation->processing_driver === 'queue'
                && in_array($operation->status, [
                    ImportExportOperation::STATUS_QUEUED,
                    ImportExportOperation::STATUS_PROCESSING,
                ], true),
            409,
        );

        ImportExportOperation::query()
            ->whereKey($operation->id)
            ->where('updated_at', '<=', now()->subSeconds(30))
            ->update([
                'processing_driver' => 'browser',
                'status' => ImportExportOperation::STATUS_PROCESSING,
                'started_at' => $operation->started_at ?? now(),
            ]);

        return ApiResponse::success($this->operationData($operation->refresh()));
    }

    public function exportCustomers(CustomerExportRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $operation = ImportExportOperation::query()->create([
            'resource' => 'customers',
            'type' => 'export',
            'status' => ImportExportOperation::STATUS_QUEUED,
            'format' => $validated['format'],
            'options' => $validated,
            'created_by' => $request->user()?->id,
        ]);

        $operation = $this->importExportProcessing->startCustomerExport($operation);

        return ApiResponse::success($this->operationData($operation), 'Customer export started.', 202);
    }

    public function importExportOperation(Request $request, ImportExportOperation $operation): JsonResponse
    {
        $this->ensureOperationAccess($request, $operation);

        return ApiResponse::success($this->operationData($operation));
    }

    public function continueCustomerExportSynchronously(
        Request $request,
        ImportExportOperation $operation,
    ): JsonResponse {
        $this->ensureOperationAccess($request, $operation);
        abort_unless($operation->type === 'export', 404);

        $operation = $this->importExportProcessing->continueCustomerExportSynchronously($operation);

        return ApiResponse::success($this->operationData($operation));
    }

    public function activeCustomerImport(Request $request): JsonResponse
    {
        $operation = ImportExportOperation::query()
            ->where('resource', 'customers')
            ->where('type', 'import')
            ->where('created_by', $request->user()?->id)
            ->whereIn('status', [
                ImportExportOperation::STATUS_QUEUED,
                ImportExportOperation::STATUS_PROCESSING,
            ])
            ->latest()
            ->first();

        return ApiResponse::success($operation ? $this->operationData($operation) : null);
    }

    public function downloadImportExportOperation(
        Request $request,
        ImportExportOperation $operation,
    ): StreamedResponse {
        $this->ensureOperationAccess($request, $operation);
        abort_unless(
            $operation->status === ImportExportOperation::STATUS_COMPLETED
                && $operation->type === 'export'
                && $operation->output_path
                && Storage::disk((string) config('import-export.storage_disk', 'local'))->exists($operation->output_path),
            404,
        );

        return Storage::disk((string) config('import-export.storage_disk', 'local'))->download(
            $operation->output_path,
            'customers-'.$operation->created_at->format('Y-m-d-His').'.'.$operation->format,
        );
    }

    public function downloadImportReport(
        Request $request,
        ImportExportOperation $operation,
        string $report,
    ): StreamedResponse {
        $this->ensureOperationAccess($request, $operation);
        abort_unless(in_array($report, ['skipped', 'problems'], true), 404);

        $path = data_get($operation->options, "reports.{$report}");
        abort_unless(
            $operation->status === ImportExportOperation::STATUS_COMPLETED
                && $operation->type === 'import'
                && is_string($path)
                && Storage::disk((string) config('import-export.storage_disk', 'local'))->exists($path),
            404,
        );

        return Storage::disk((string) config('import-export.storage_disk', 'local'))->download(
            $path,
            "customers-import-{$report}-{$operation->created_at->format('Y-m-d-His')}.csv",
        );
    }

    public function show(Request $request, Customer $customer): JsonResponse
    {
        $this->ensureCustomerAccess($request, $customer);
        $customer->loadMissing([
            'portalUser:id,email',
            'creator:id,name',
            'assignee:id,name',
        ]);

        $orderQuery = $this->customers->profileOrdersQuery($customer);
        $orders = (clone $orderQuery)
            ->with('assignee:id,name')
            ->latest()
            ->limit(50)
            ->get([
                'id', 'order_number', 'assigned_to', 'order_status', 'payment_status',
                'currency', 'grand_total', 'placed_at', 'created_at',
            ]);

        $proposals = collect();
        $proposalCount = 0;

        if ($request->user()?->hasPermission('proposals')) {
            $proposalQuery = Proposal::query()
                ->visibleTo($request->user())
                ->where('customer_id', $customer->id);
            $proposalCount = (clone $proposalQuery)->count();
            $proposals = $proposalQuery->with('assignee:id,name')
                ->latest('proposal_date')
                ->latest()
                ->limit(50)
                ->get([
                    'id', 'proposal_no', 'revision_no', 'customer_type', 'assigned_to', 'billing_name', 'title',
                    'currency', 'total', 'status', 'proposal_date', 'expiry_date',
                    'converted_quotation_id', 'converted_invoice_id',
                ]);
        }

        $quotations = collect();
        $quotationCount = 0;

        if ($request->user()?->hasPermission('quotations')) {
            $quotationQuery = Quotation::query()
                ->visibleTo($request->user())
                ->where('customer_id', $customer->id);
            $quotationCount = (clone $quotationQuery)->count();
            $quotations = $quotationQuery->with('assignee:id,name')
                ->latest('issue_date')
                ->latest()
                ->limit(50)
                ->get([
                    'id', 'quotation_no', 'revision_no', 'customer_type', 'assigned_to', 'billing_name', 'subject',
                    'currency', 'total', 'status', 'issue_date', 'expiry_date', 'service_date',
                    'converted_invoice_id',
                ]);
        }

        $customerInvoices = $this->customers->profileInvoicesQuery($customer, $orderQuery);
        $payments = $this->customers->profilePayments($customer);

        $activities = DB::table('activity_timelines')
            ->leftJoin('ecommerce_orders', function ($join): void {
                $join->on('ecommerce_orders.id', '=', 'activity_timelines.subject_id')
                    ->where('activity_timelines.subject_type', EcommerceOrder::MORPH_CLASS);
            })
            ->leftJoin('users', 'users.id', '=', 'activity_timelines.user_id')
            ->where(function ($query) use ($customer, $orderQuery): void {
                $query->where(function ($query) use ($customer): void {
                    $query->whereIn('activity_timelines.subject_type', [Customer::class, $customer->getMorphClass()])
                        ->where('activity_timelines.subject_id', $customer->id);
                })->orWhere(function ($query) use ($orderQuery): void {
                        $query->where('activity_timelines.subject_type', EcommerceOrder::MORPH_CLASS)
                            ->whereIn('activity_timelines.subject_id', (clone $orderQuery)->select('id'));
                });
            })
            ->select(
                'activity_timelines.id',
                'activity_timelines.type',
                'activity_timelines.title',
                'activity_timelines.description',
                'activity_timelines.module_key',
                'activity_timelines.created_at',
                'ecommerce_orders.id as order_id',
                'ecommerce_orders.order_number',
                'users.name as actor_name',
            )
            ->orderByDesc('activity_timelines.created_at')
            ->limit(50)
            ->get();

        $documents = $this->customers->documents($customer, $orderQuery);
        $stats = $this->customers->profileStats($orderQuery, $customerInvoices, $orders->first());
        $profitSummary = $request->user()?->hasPermission('expenses')
            ? $this->customers->profileProfitSummary($customer, $stats)
            : null;
        $stats['profit_totals'] = $profitSummary['totals'] ?? null;

        return response()->json([
            'data' => $customer,
            'stats' => $stats,
            'orders' => $orders,
            'proposals' => ProposalListResource::collection($proposals),
            'quotations' => QuotationListResource::collection($quotations),
            'payments' => PaymentTransactionResource::collection($payments->items()),
            'payments_meta' => $this->paymentPaginationMeta($payments),
            'payment_summary' => $this->customers->profilePaymentSummary($customer),
            'counts' => [
                'proposals' => $proposalCount,
                'quotations' => $quotationCount,
            ],
            'finance_counts' => [
                'invoices' => $request->user()?->hasPermission('invoices') ? (clone $customerInvoices)->count() : 0,
                'transactions' => $payments->total(),
                'expenses' => $profitSummary['expense_count'] ?? 0,
            ],
            'activities' => $activities,
            'documents' => $documents,
        ]);
    }

    public function payments(CustomerPaymentsRequest $request, Customer $customer): JsonResponse
    {
        $this->ensureCustomerAccess($request, $customer);
        $filters = $request->validated();
        $payments = $this->customers->profilePayments($customer, (int) ($filters['per_page'] ?? 20), (int) ($filters['page'] ?? 1));

        return response()->json([
            'success' => true,
            'message' => 'Customer transactions loaded successfully.',
            'data' => PaymentTransactionResource::collection($payments->items()),
            'meta' => $this->paymentPaginationMeta($payments),
            ...(($filters['include_summary'] ?? true) ? ['summary' => $this->customers->profilePaymentSummary($customer)] : []),
        ]);
    }

    public function finance(CustomerFinanceRequest $request, Customer $customer): JsonResponse
    {
        $this->ensureCustomerAccess($request, $customer);
        $filters = $request->validated();
        $records = $this->customers->profileFinance($customer, $filters);
        $resource = match ($filters['section'] ?? 'invoices') {
            'transactions' => PaymentTransactionResource::class,
            'expenses' => ExpenseResource::class,
            default => InvoiceResource::class,
        };

        return response()->json([
            'success' => true,
            'message' => 'Customer financial history loaded successfully.',
            'data' => $resource::collection($records->items()),
            'meta' => $this->paymentPaginationMeta($records),
        ]);
    }

    private function paymentPaginationMeta(LengthAwarePaginator $payments): array
    {
        return [
            'current_page' => $payments->currentPage(),
            'per_page' => $payments->perPage(),
            'last_page' => $payments->lastPage(),
            'total' => $payments->total(),
            'from' => $payments->firstItem(),
            'to' => $payments->lastItem(),
        ];
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate($this->rules($request));
        $portalData = Arr::only($validated, $this->portalFields());
        $customerData = Arr::except($validated, $this->portalFields());

        [$customer, $portalUser] = DB::transaction(function () use ($customerData, $portalData, $request): array {
            $customer = $this->customers->create($customerData, $request->user());
            $portalUser = $portalData !== []
                ? $this->customerPortal->provision($customer, $portalData, $request->user())
                : null;

            return [$customer, $portalUser];
        });

        if ($portalUser && (bool) ($portalData['send_set_password_email'] ?? false)) {
            $this->customerPortal->sendSetupInvitation($customer, $portalUser, $request->user());
        }

        return response()->json([
            'status' => true,
            'message' => 'Customer created successfully.',
            'data' => $customer->fresh(),
        ], 201);
    }

    public function update(Request $request, Customer $customer): JsonResponse
    {
        $this->ensureCustomerAccess($request, $customer);
        $validated = $request->validate($this->rules($request));
        $portalData = Arr::only($validated, $this->portalFields());
        $customerData = Arr::except($validated, $this->portalFields());

        $portalUser = DB::transaction(function () use ($customer, $customerData, $portalData, $request) {
            $this->customers->update($customer, $customerData, $request->user());
            $portalUser = $portalData !== []
                ? $this->customerPortal->provision($customer, $portalData, $request->user())
                : null;

            return $portalUser;
        });

        if ($portalUser && (bool) ($portalData['send_set_password_email'] ?? false)) {
            $this->customerPortal->sendSetupInvitation($customer, $portalUser, $request->user());
        }

        if (array_key_exists('timezone', $customerData) && $customer->portal_user_id) {
            $customer->portalUser()->update(['timezone' => $customerData['timezone']]);
        }

        return response()->json(['status' => true, 'message' => 'Customer updated successfully.']);
    }

    public function storeDocuments(StoreCustomerDocumentsRequest $request, Customer $customer): JsonResponse
    {
        $this->ensureCustomerAccess($request, $customer);
        $validated = $request->validated();

        DB::transaction(fn () => $this->customers->storeDocuments(
            $customer,
            $validated['documents'],
            $validated['titles'] ?? [],
            $request->user(),
        ));

        return response()->json([
            'status' => true,
            'message' => 'Customer documents uploaded successfully.',
        ], 201);
    }

    private function rules(Request $request): array
    {
        $customer = $request->route('customer');
        $portalEmailRule = Rule::unique('users', 'email');

        if ($customer instanceof Customer && $customer->portal_user_id) {
            $portalEmailRule->ignore($customer->portal_user_id);
        }

        return [
            // Identity
            'customer_type' => 'nullable|in:individual,company',
            'name' => 'nullable|string|max:255',
            'first_name' => 'nullable|string|max:120',
            'last_name' => 'nullable|string|max:120',
            'company_name' => 'nullable|string|max:255',
            'contact_person' => 'nullable|string|max:255',
            'designation' => 'nullable|string|max:100',
            // Contact
            'email' => 'nullable|email|max:255',
            'phone' => 'required|string|max:30',
            'whatsapp_number' => 'nullable|string|max:30',
            // Individual extras
            'gender' => 'nullable|in:male,female,other',
            'date_of_birth' => 'nullable|date',
            'nationality' => 'nullable|string|max:100',
            // Company extras
            'website' => 'nullable|string|max:255',
            'trade_license_no' => 'nullable|string|max:100',
            // Present address
            'present_country_id' => 'nullable|integer',
            'present_country' => 'nullable|string|max:100',
            'present_state' => 'nullable|string|max:100',
            'present_district' => 'nullable|string|max:100',
            'present_city' => 'nullable|string|max:100',
            'present_area' => 'nullable|string|max:100',
            'present_postal_code' => 'nullable|string|max:30',
            'present_address' => 'nullable|string|max:500',
            'same_address' => 'boolean',
            // Permanent address
            'permanent_country_id' => 'nullable|integer',
            'permanent_country' => 'nullable|string|max:100',
            'permanent_state' => 'nullable|string|max:100',
            'permanent_district' => 'nullable|string|max:100',
            'permanent_city' => 'nullable|string|max:100',
            'permanent_area' => 'nullable|string|max:100',
            'permanent_postal_code' => 'nullable|string|max:30',
            'permanent_address' => 'nullable|string|max:500',
            // Emergency contact
            'emergency_contact_name' => 'nullable|string|max:255',
            'emergency_relationship' => 'nullable|string|max:50',
            'emergency_phone' => 'nullable|string|max:30',
            'emergency_whatsapp' => 'nullable|string|max:30',
            'emergency_address' => 'nullable|string|max:500',
            'emergency_notes' => 'nullable|string|max:1000',
            // Additional information
            'national_id' => 'nullable|string|max:50',
            'preferred_language' => 'nullable|string|max:50',
            'timezone' => ['nullable', 'timezone:all'],
            'notes' => 'nullable|string|max:2000',
            // Meta
            'status' => 'nullable|in:active,pending,inactive,blocked',
            'priority' => 'nullable|in:low,medium,high',
            'assigned_to' => [
                'nullable',
                'integer',
                Rule::exists('users', 'id')->where('user_type', 'admin'),
            ],
            'portal_enabled' => ['nullable', 'boolean'],
            'portal_email' => [
                Rule::requiredIf(fn (): bool => $request->boolean('portal_enabled')),
                'nullable',
                'email',
                'max:255',
                $portalEmailRule,
            ],
            'portal_password' => [Rule::requiredIf(fn (): bool => $request->boolean('portal_enabled') && ! $request->boolean('send_set_password_email')), 'nullable', 'string', 'min:8', 'confirmed'],
            'portal_password_confirmation' => ['nullable', 'string', 'min:8'],
            'send_set_password_email' => ['nullable', 'boolean'],
        ];
    }

    private function portalFields(): array
    {
        return ['portal_enabled', 'portal_email', 'portal_password', 'portal_password_confirmation', 'send_set_password_email'];
    }

    public function destroy(Request $request, Customer $customer): JsonResponse
    {
        $this->ensureCustomerAccess($request, $customer);
        $this->customers->delete($customer, $request->user());

        return response()->json(['message' => 'Customer deleted successfully.']);
    }

    public function previewDocument(Customer $customer, Attachment $attachment): Response
    {
        $this->ensureCustomerAccess(request(), $customer);
        $this->ensureCustomerDocument($customer, $attachment);
        $stream = MediaStorage::filesystemForProfile((int) $attachment->media->storage_profile_id)
            ->readStream($attachment->media->path);

        abort_unless(is_resource($stream), 404);

        return response()->stream(static function () use ($stream): void {
            fpassthru($stream);
            fclose($stream);
        }, 200, [
            'Content-Type' => $attachment->media->mime_type ?: 'application/octet-stream',
            'Content-Disposition' => HeaderUtils::makeDisposition(HeaderUtils::DISPOSITION_INLINE, $attachment->media->original_name),
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function downloadDocument(Customer $customer, Attachment $attachment): Response
    {
        $this->ensureCustomerAccess(request(), $customer);
        $this->ensureCustomerDocument($customer, $attachment);
        $stream = MediaStorage::filesystemForProfile((int) $attachment->media->storage_profile_id)
            ->readStream($attachment->media->path);

        abort_unless(is_resource($stream), 404);

        return response()->streamDownload(static function () use ($stream): void {
            fpassthru($stream);
            fclose($stream);
        }, $attachment->media->original_name, [
            'Content-Type' => $attachment->media->mime_type ?: 'application/octet-stream',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function bulkAction(CustomerBulkActionRequest $request): JsonResponse
    {
        $result = $this->customers->bulkAction($request->validated(), $request->user());
        $verb = $result['action'] === 'delete' ? 'deleted' : 'updated';
        $noun = $result['processed_count'] === 1 ? 'customer' : 'customers';

        return ApiResponse::success(
            $result,
            "{$result['processed_count']} {$noun} {$verb} successfully.",
        );
    }

    private function operationData(ImportExportOperation $operation): array
    {
        return [
            'id' => $operation->id,
            'resource' => $operation->resource,
            'type' => $operation->type,
            'status' => $operation->status,
            'processing_driver' => $operation->processing_driver,
            'format' => $operation->format,
            'summary' => $operation->summary,
            'reports' => array_keys(array_filter(data_get($operation->options, 'reports', []))),
            'progress' => [
                'processed' => $operation->progress_processed,
                'total' => $operation->progress_total,
                'percentage' => $operation->progress_total > 0
                    ? (int) floor(($operation->progress_processed / $operation->progress_total) * 100)
                    : 0,
            ],
            'error_message' => $operation->error_message,
            'created_at' => $operation->created_at?->toISOString(),
            'completed_at' => $operation->completed_at?->toISOString(),
        ];
    }

    private function ensureOperationAccess(Request $request, ImportExportOperation $operation): void
    {
        abort_unless(
            $operation->resource === 'customers'
                && ($request->user()?->isSuperAdmin() || $operation->created_by === $request->user()?->id),
            404,
        );
    }

    private function ensureCustomerDocument(Customer $customer, Attachment $attachment): void
    {
        $attachment->loadMissing('media');

        abort_unless(
            ((int) $attachment->customer_id === (int) $customer->id
                || ($attachment->attachable_type === $customer->getMorphClass()
                    && (int) $attachment->attachable_id === (int) $customer->id))
                && $attachment->media
                && MediaStorage::filesystemForProfile((int) $attachment->media->storage_profile_id)
                    ->exists($attachment->media->path),
            404,
        );
    }

    private function ensureCustomerAccess(Request $request, Customer $customer): void
    {
        abort_unless($this->customers->canView($customer, $request->user()), 404);
    }
}
