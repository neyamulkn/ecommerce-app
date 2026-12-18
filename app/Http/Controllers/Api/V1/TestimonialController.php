<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\TestimonialFeaturedRequest;
use App\Http\Requests\TestimonialIndexRequest;
use App\Http\Requests\TestimonialReorderRequest;
use App\Http\Requests\TestimonialRequest;
use App\Http\Requests\TestimonialStatusRequest;
use App\Http\Resources\PublicTestimonialResource;
use App\Http\Resources\TestimonialResource;
use App\Models\Testimonial;
use App\Services\TestimonialService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TestimonialController extends Controller
{
    public function __construct(private readonly TestimonialService $testimonials) {}

    public function index(TestimonialIndexRequest $request): JsonResponse
    {
        $this->authorizeAction($request, 'testimonials');
        $paginator = $this->testimonials->paginate($request->validated());

        return ApiResponse::paginated(
            $paginator,
            TestimonialResource::collection($paginator->items()),
            'Testimonials retrieved successfully.'
        );
    }

    public function published(TestimonialIndexRequest $request): JsonResponse
    {
        return ApiResponse::success([
            'items' => PublicTestimonialResource::collection($this->testimonials->published($request->validated())),
        ], 'Testimonials retrieved successfully.');
    }

    public function store(TestimonialRequest $request): JsonResponse
    {
        $this->authorizeAction($request, 'testimonials-create');

        return ApiResponse::success(
            new TestimonialResource($this->testimonials->create($request->validated(), $request->user()?->id)),
            'Testimonial created successfully.',
            201
        );
    }

    public function show(Request $request, Testimonial $testimonial): JsonResponse
    {
        $this->authorizeAction($request, 'testimonials');

        return ApiResponse::success(new TestimonialResource($testimonial), 'Testimonial retrieved successfully.');
    }

    public function update(TestimonialRequest $request, Testimonial $testimonial): JsonResponse
    {
        $this->authorizeAction($request, 'testimonials-edit');

        return ApiResponse::success(
            new TestimonialResource($this->testimonials->update($testimonial, $request->validated(), $request->user()?->id)),
            'Testimonial updated successfully.'
        );
    }

    public function destroy(Request $request, Testimonial $testimonial): JsonResponse
    {
        $this->authorizeAction($request, 'testimonials-delete');
        $this->testimonials->delete($testimonial);

        return ApiResponse::success(message: 'Testimonial deleted successfully.');
    }

    public function updateStatus(TestimonialStatusRequest $request, Testimonial $testimonial): JsonResponse
    {
        $this->authorizeAction($request, 'testimonials-edit');

        return ApiResponse::success(
            new TestimonialResource($this->testimonials->updateStatus($testimonial, $request->validated('status'), $request->user()?->id)),
            'Testimonial status updated successfully.'
        );
    }

    public function updateFeatured(TestimonialFeaturedRequest $request, Testimonial $testimonial): JsonResponse
    {
        $this->authorizeAction($request, 'testimonials-edit');

        return ApiResponse::success(
            new TestimonialResource($this->testimonials->updateFeatured($testimonial, $request->boolean('is_featured'), $request->user()?->id)),
            'Testimonial featured status updated successfully.'
        );
    }

    public function reorder(TestimonialReorderRequest $request): JsonResponse
    {
        $this->authorizeAction($request, 'testimonials-edit');
        $this->testimonials->reorder($request->validated('items'), $request->user()?->id);

        return ApiResponse::success(message: 'Testimonials reordered successfully.');
    }

    private function authorizeAction(Request $request, string $permission): void
    {
        abort_unless($request->user()?->hasPermission($permission), 403, 'You do not have permission to manage testimonials.');
    }
}
