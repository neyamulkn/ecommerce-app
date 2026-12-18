<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\BuilderTemplateIndexRequest;
use App\Http\Requests\Admin\BuilderTemplateLocaleRequest;
use App\Http\Requests\Admin\BuilderTemplateSaveRequest;
use App\Http\Resources\Admin\BuilderTemplateResource;
use App\Models\BuilderTemplate;
use App\Services\Builder\BuilderTemplatePreviewResolver;
use App\Services\Builder\DetailsBuilderService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

class BuilderTemplateController extends Controller
{
    public function __construct(
        private readonly DetailsBuilderService $service,
        private readonly BuilderTemplatePreviewResolver $previewResolver
    ) {}

    public function index(BuilderTemplateIndexRequest $request): JsonResponse
    {
        $templates = $this->service->paginateTemplates($request->validated());

        return ApiResponse::paginated(
            $templates,
            BuilderTemplateResource::collection($templates->items()),
            'Details templates retrieved successfully.'
        );
    }

    public function showByContext(
        BuilderTemplateLocaleRequest $request,
        string $context
    ): JsonResponse {
        return ApiResponse::success(
            new BuilderTemplateResource(
                $this->service->templateByContext($context, $request->locale())
            ),
            'Details template retrieved successfully.'
        );
    }

    public function edit(
        BuilderTemplateLocaleRequest $request,
        BuilderTemplate $builderTemplate
    ): JsonResponse {
        $template = $this->service->templateForLocale(
            $builderTemplate,
            $request->locale()
        );
        $payload = $this->service->editTemplate($template);
        $preview = $this->previewResolver->resolve($template, $request);
        $payload['entity'] = $preview['entity'] ?? null;
        $payload['preview'] = $preview;

        return response()->json($payload);
    }

    public function save(
        BuilderTemplateSaveRequest $request,
        BuilderTemplate $builderTemplate
    ): JsonResponse {
        $template = $this->service->templateForLocale($builderTemplate, $request->locale());
        $result = $this->service->saveTemplate(
            $template,
            $request->validated('sections', []),
            $request->user()?->id,
            $request->validated('sync_mode', 'structure_only')
        );

        return ApiResponse::success($result, 'Details template saved successfully.');
    }
}
