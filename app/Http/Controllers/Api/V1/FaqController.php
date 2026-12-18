<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\FaqIndexRequest;
use App\Http\Requests\FaqRequest;
use App\Http\Requests\FaqStatusRequest;
use App\Http\Resources\FaqResource;
use App\Http\Resources\PublicFaqResource;
use App\Models\Faq;
use App\Services\FaqService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FaqController extends Controller
{
    public function __construct(private readonly FaqService $faqs) {}

    public function index(FaqIndexRequest $request): JsonResponse
    {
        $this->authorizeAction($request, 'faq');
        $paginator = $this->faqs->paginate($request->validated());

        return ApiResponse::paginated(
            $paginator,
            FaqResource::collection($paginator->items()),
            'FAQs retrieved successfully.'
        );
    }

    public function published(FaqIndexRequest $request): JsonResponse
    {
        return ApiResponse::success([
            'items' => PublicFaqResource::collection($this->faqs->published($request->validated())),
        ], 'FAQs retrieved successfully.');
    }

    public function store(FaqRequest $request): JsonResponse
    {
        $this->authorizeAction($request, 'faq-create');

        return ApiResponse::success(
            new FaqResource($this->faqs->create($request->validated(), $request->user()?->id)),
            'FAQ created successfully.',
            201
        );
    }

    public function show(Request $request, Faq $faq): JsonResponse
    {
        $this->authorizeAction($request, 'faq');
        $this->ensureGlobalFaq($faq);

        return ApiResponse::success(new FaqResource($faq), 'FAQ retrieved successfully.');
    }

    public function update(FaqRequest $request, Faq $faq): JsonResponse
    {
        $this->authorizeAction($request, 'faq-edit');
        $this->ensureGlobalFaq($faq);

        return ApiResponse::success(
            new FaqResource($this->faqs->update($faq, $request->validated(), $request->user()?->id)),
            'FAQ updated successfully.'
        );
    }

    public function destroy(Request $request, Faq $faq): JsonResponse
    {
        $this->authorizeAction($request, 'faq-delete');
        $this->ensureGlobalFaq($faq);
        $this->faqs->delete($faq);

        return ApiResponse::success(message: 'FAQ deleted successfully.');
    }

    public function updateStatus(FaqStatusRequest $request, Faq $faq): JsonResponse
    {
        $this->authorizeAction($request, 'faq-edit');
        $this->ensureGlobalFaq($faq);

        return ApiResponse::success(
            new FaqResource($this->faqs->updateStatus($faq, $request->validated('status'), $request->user()?->id)),
            'FAQ status updated successfully.'
        );
    }

    private function authorizeAction(Request $request, string $permission): void
    {
        abort_unless(
            $request->user()?->hasPermission($permission),
            403,
            'You do not have permission to manage FAQs.'
        );
    }

    private function ensureGlobalFaq(Faq $faq): void
    {
        abort_if($faq->faqable_type !== null || $faq->faqable_id !== null, 404);
    }
}
