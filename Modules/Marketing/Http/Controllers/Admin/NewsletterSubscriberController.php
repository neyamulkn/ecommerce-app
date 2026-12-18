<?php

namespace Modules\Marketing\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\NewsletterSubscriber;
use App\Services\NewsletterService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\Marketing\Http\Requests\ImportNewsletterSubscribersRequest;
use Modules\Marketing\Http\Requests\NewsletterSubscriberBulkRequest;
use Modules\Marketing\Http\Requests\NewsletterSubscribersRequest;
use Modules\Marketing\Http\Requests\UpdateNewsletterSubscriberRequest;
use Modules\Marketing\Http\Resources\NewsletterSubscriberResource;
use Modules\Marketing\Services\NewsletterSubscriberService;
use Symfony\Component\HttpFoundation\StreamedResponse;

class NewsletterSubscriberController extends Controller
{
    public function index(NewsletterSubscribersRequest $request, NewsletterSubscriberService $service): JsonResponse
    {
        $items = $service->paginate($request->validated());

        return ApiResponse::paginated($items, NewsletterSubscriberResource::collection($items));
    }

    public function store(ImportNewsletterSubscribersRequest $request, NewsletterSubscriberService $service): JsonResponse
    {
        return ApiResponse::success($service->import($request->validated()), $request->boolean('preview') ? 'Review the subscriber list before importing.' : 'Subscribers saved. Existing addresses were left unchanged.');
    }

    public function unsubscribe(NewsletterSubscriber $subscriber, NewsletterService $service): JsonResponse
    {
        $service->unsubscribe($subscriber);

        return ApiResponse::success(message: 'Subscriber unsubscribed.');
    }

    public function update(UpdateNewsletterSubscriberRequest $request, NewsletterSubscriber $subscriber, NewsletterSubscriberService $service): JsonResponse
    {
        return ApiResponse::success(new NewsletterSubscriberResource($service->update($subscriber, $request->validated())), 'Subscriber updated.');
    }

    public function bulk(NewsletterSubscriberBulkRequest $request, NewsletterSubscriberService $service): JsonResponse
    {
        $data = $request->validated();

        return ApiResponse::success(['affected' => $service->bulk($data['action'], $data['ids'])], 'Subscribers updated.');
    }

    public function destroy(NewsletterSubscriber $subscriber, NewsletterSubscriberService $service): JsonResponse
    {
        $service->bulk('delete', [$subscriber->id]);

        return ApiResponse::success(message: 'Subscriber deleted.');
    }

    public function export(NewsletterSubscribersRequest $request, NewsletterSubscriberService $service): StreamedResponse
    {
        return $service->export($request->validated());
    }
}
