<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\Communication\StoreCommunicationProviderTemplateRequest;
use App\Http\Requests\Admin\Communication\SyncCommunicationProviderTemplatesRequest;
use App\Http\Requests\Admin\CommunicationProviderTemplateIndexRequest;
use App\Http\Resources\Admin\CommunicationProviderTemplateResource;
use App\Http\Resources\CommunicationAccountResource;
use App\Models\CommunicationAccount;
use App\Models\CommunicationProviderTemplate;
use App\Services\CommunicationProviderTemplateService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use RuntimeException;

class CommunicationProviderTemplateController extends Controller
{
    public function __construct(private readonly CommunicationProviderTemplateService $templates) {}

    public function index(CommunicationProviderTemplateIndexRequest $request): JsonResponse
    {
        $templates = $this->templates->paginate($request->validated());

        return ApiResponse::paginated(
            $templates,
            CommunicationProviderTemplateResource::collection($templates->items()),
            'Provider templates retrieved successfully.',
        );
    }

    public function store(StoreCommunicationProviderTemplateRequest $request): JsonResponse
    {
        $account = CommunicationAccount::query()->findOrFail($request->integer('account_id'));

        try {
            $template = $this->templates->createMetaTemplate($account, $request->validated());
        } catch (RuntimeException $exception) {
            report($exception);

            return ApiResponse::error($exception->getMessage() ?: 'Template submission failed.', 422);
        }

        return ApiResponse::success(
            new CommunicationProviderTemplateResource($template->load('account:id,label')),
            'Template submitted to Meta for review.',
            201,
        );
    }

    public function sync(SyncCommunicationProviderTemplatesRequest $request): JsonResponse
    {
        $account = CommunicationAccount::query()->findOrFail($request->integer('account_id'));

        try {
            $result = $this->templates->syncFromMeta($account);
        } catch (RuntimeException $exception) {
            report($exception);

            return ApiResponse::error($exception->getMessage() ?: 'Template sync failed.', 422);
        }

        return ApiResponse::success(
            $result,
            "Synced {$result['synced']} templates from Meta.",
        );
    }

    public function makeDefault(
        CommunicationProviderTemplate $communicationProviderTemplate,
    ): JsonResponse {
        try {
            $account = $this->templates->makeDefault($communicationProviderTemplate);
        } catch (RuntimeException $exception) {
            report($exception);

            return ApiResponse::error($exception->getMessage() ?: 'Default template update failed.', 422);
        }

        return ApiResponse::success(
            new CommunicationAccountResource($account),
            'Default WhatsApp template updated.',
        );
    }
}
