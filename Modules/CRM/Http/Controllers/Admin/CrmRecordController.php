<?php

namespace Modules\CRM\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\CRM\Http\Requests\CheckCrmLeadDuplicatesRequest;
use Modules\CRM\Http\Requests\ConvertCrmLeadRequest;
use Modules\CRM\Http\Requests\CrmLeadBulkActionRequest;
use Modules\CRM\Http\Requests\CrmLeadReorderRequest;
use Modules\CRM\Http\Requests\CrmRecordRequest;
use Modules\CRM\Http\Requests\CrmActivityListRequest;
use Modules\CRM\Http\Requests\CrmFollowUpBulkActionRequest;
use Modules\CRM\Http\Resources\CrmRecordResource;
use Modules\CRM\Models\CrmCustomer;
use Modules\CRM\Models\CrmLead;
use Modules\CRM\Services\CrmRecordService;
use Modules\CRM\Services\CrmFollowUpBulkActionService;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class CrmRecordController extends Controller
{
    public function __construct(private readonly CrmRecordService $records) {}

    public function index(CrmActivityListRequest $request, string $entity): JsonResponse
    {
        $this->ensurePermission($request, $entity, 'view');

        $items = $this->records->list($entity, $request->query(), $request->user());

        if ($entity === 'leads') {
            return ApiResponse::success([
                'items' => CrmRecordResource::collection($items->items()),
                'meta' => ApiResponse::paginationMeta($items),
                'summary' => $request->boolean('pipeline_view')
                    ? []
                    : $this->records->leadSummary($request->user()),
            ]);
        }

        if ($entity === 'follow-ups') {
            return ApiResponse::success([
                'items' => CrmRecordResource::collection($items->items()),
                'meta' => ApiResponse::paginationMeta($items),
                'summary' => $this->records->followUpSummary($request->query(), $request->user()),
            ]);
        }

        return ApiResponse::paginated($items, CrmRecordResource::collection($items->items()));
    }

    public function store(CrmRecordRequest $request, string $entity): JsonResponse
    {
        $this->ensurePermission($request, $entity, 'create');

        $record = $this->records->create($entity, $request->validated(), $request->user());

        return ApiResponse::success(new CrmRecordResource($record), 'CRM record created successfully.', 201);
    }

    public function show(Request $request, string $entity, int $record): JsonResponse
    {
        $this->ensurePermission($request, $entity, 'view');

        $model = $this->records->find($entity, $record);
        $this->records->authorizeRecordAccess($entity, $model, $request->user(), $entity === 'leads');

        return ApiResponse::success(new CrmRecordResource($model));
    }

    public function customerProfile(Request $request, CrmCustomer $customer): JsonResponse
    {
        $this->ensurePermission($request, 'customers', 'view');
        $this->records->authorizeRecordAccess('customers', $customer, $request->user());

        return ApiResponse::success($this->records->customerProfile($customer, $request->user()));
    }

    public function customerDuplicates(Request $request, CrmCustomer $customer): JsonResponse
    {
        $this->ensurePermission($request, 'customers', 'view');
        $this->records->authorizeRecordAccess('customers', $customer, $request->user());

        return ApiResponse::success($this->records->duplicateCustomers($customer, $request->user()));
    }

    public function leadProfile(Request $request, CrmLead $lead): JsonResponse
    {
        $this->ensurePermission($request, 'leads', 'view');
        $this->records->authorizeRecordAccess('leads', $lead, $request->user(), true);

        return ApiResponse::success($this->records->leadProfile($lead, $request->user()));
    }

    public function leadDuplicates(Request $request, CrmLead $lead): JsonResponse
    {
        $this->ensurePermission($request, 'leads', 'view');
        $this->records->authorizeRecordAccess('leads', $lead, $request->user());

        return ApiResponse::success($this->records->duplicateLeads($lead, $request->user()));
    }

    public function downloadLeadDocuments(Request $request, CrmLead $lead): BinaryFileResponse
    {
        $this->ensurePermission($request, 'documents', 'view');
        $this->records->authorizeRecordAccess('leads', $lead, $request->user());

        $download = $this->records->leadDocumentsZip($lead, $request->user());

        return response()
            ->download($download['path'], $download['name'], ['Content-Type' => 'application/zip'])
            ->deleteFileAfterSend();
    }

    public function checkLeadDuplicates(CheckCrmLeadDuplicatesRequest $request): JsonResponse
    {
        $this->ensurePermission($request, 'leads', 'view');

        return ApiResponse::success($this->records->checkLeadDuplicates($request->validated(), $request->user()));
    }

    public function reorderLeads(CrmLeadReorderRequest $request): JsonResponse
    {
        $this->ensurePermission($request, 'leads', 'edit');

        $leads = $this->records->reorderLeads($request->validated('leads'), $request->user());

        return ApiResponse::success(CrmRecordResource::collection($leads), 'Lead order updated successfully.');
    }

    public function bulkLeadAction(CrmLeadBulkActionRequest $request): JsonResponse
    {
        $payload = $request->validated();
        if ($payload['action'] === 'schedule_follow_up') {
            $this->ensurePermission($request, 'leads', 'view');
            $this->ensurePermission($request, 'follow-ups', 'create');
            $result = $this->records->bulkLeadAction($payload, $request->user());

            return ApiResponse::success($result, "{$result['processed_count']} follow-ups scheduled; {$result['skipped_count']} leads skipped.");
        }

        $this->ensurePermission(
            $request,
            'leads',
            $payload['action'] === 'delete' ? 'delete' : 'edit'
        );
        $result = $this->records->bulkLeadAction($payload, $request->user());

        return ApiResponse::success(
            $result,
            "{$result['processed_count']} leads updated; {$result['skipped_count']} skipped."
        );
    }

    public function bulkFollowUpAction(CrmFollowUpBulkActionRequest $request, CrmFollowUpBulkActionService $bulkActions): JsonResponse
    {
        $payload = $request->validated();
        $this->ensurePermission($request, 'follow-ups', $payload['action'] === 'delete' ? 'delete' : 'edit');
        $result = $bulkActions->handle($payload, $request->user());

        return ApiResponse::success(
            $result,
            "{$result['processed_count']} follow-ups updated; {$result['unchanged_count']} unchanged; {$result['skipped_count']} skipped."
        );
    }

    public function update(CrmRecordRequest $request, string $entity, int $record): JsonResponse
    {
        $this->ensurePermission($request, $entity, 'edit');

        $model = $this->records->find($entity, $record);
        $this->records->authorizeRecordAccess($entity, $model, $request->user());
        $updated = $this->records->update($entity, $model, $request->validated(), $request->user());

        return ApiResponse::success(new CrmRecordResource($updated), 'CRM record updated successfully.');
    }

    public function destroy(Request $request, string $entity, int $record): JsonResponse
    {
        $this->ensurePermission($request, $entity, 'delete');

        $model = $this->records->find($entity, $record);
        $this->records->authorizeRecordAccess($entity, $model, $request->user());
        $this->records->delete($model);

        return ApiResponse::success(message: 'CRM record deleted successfully.');
    }

    public function convertLead(ConvertCrmLeadRequest $request, CrmLead $lead): JsonResponse
    {
        $this->ensurePermission($request, 'leads', 'convert');
        $this->records->authorizeRecordAccess('leads', $lead, $request->user());

        $customer = $this->records->convertLead($lead, $request->validated(), $request->user());

        return ApiResponse::success(new CrmRecordResource($customer), 'Lead converted to customer successfully.');
    }

    private function ensurePermission(Request $request, string $entity, string $action): void
    {
        $user = $request->user();

        if (! $user) {
            throw new AuthorizationException;
        }

        $permission = match (true) {
            in_array($entity, ['setting-options', 'pipeline-stages'], true) && $action === 'view' => 'crm-settings',
            in_array($entity, ['setting-options', 'pipeline-stages'], true) => 'crm-settings-edit',
            $action === 'view' => 'crm-'.$this->permissionEntity($entity),
            $action === 'convert' => 'crm-leads-convert',
            default => 'crm-'.$this->permissionEntity($entity).'-'.$action,
        };

        if (! $user->hasPermission($permission)) {
            throw new AuthorizationException;
        }
    }

    private function permissionEntity(string $entity): string
    {
        return match ($entity) {
            'follow-ups' => 'follow-ups',
            default => $entity,
        };
    }
}
