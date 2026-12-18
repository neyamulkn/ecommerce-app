<?php

namespace Modules\Conversations\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Conversations\Models\ChannelAccount;
use Modules\Conversations\Models\ChannelTemplate;
use Modules\Conversations\Http\Requests\StoreMetaTemplateRequest;
use Modules\Conversations\Services\TemplateService;
use RuntimeException;

class TemplateController extends Controller
{
    public function __construct(private readonly TemplateService $templates)
    {
    }

    public function index(Request $request): JsonResponse
    {
        return ApiResponse::success(
            $this->templates->list($request->only(['is_quick_reply', 'channel', 'account_id']))
        );
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:150',
            'body' => 'required|string|max:1024',
            'shortcut' => 'nullable|string|max:50',
        ]);

        return ApiResponse::success($this->templates->createQuickReply($data), 'Quick reply created.', 201);
    }

    public function storeMeta(StoreMetaTemplateRequest $request): JsonResponse
    {
        $data = $request->validated();
        $account = ChannelAccount::query()->findOrFail($data['account_id']);

        try {
            $template = $this->templates->createMetaTemplate($account, $data);
            $this->templates->syncFromMeta($account);
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success($template->refresh(), 'Template submitted to Meta for review.', 201);
    }

    public function update(Request $request, ChannelTemplate $template): JsonResponse
    {
        $data = $request->validate([
            'name' => 'sometimes|required|string|max:150',
            'body' => 'sometimes|required|string|max:1024',
            'shortcut' => 'nullable|string|max:50',
        ]);

        return ApiResponse::success($this->templates->updateQuickReply($template, $data), 'Quick reply updated.');
    }

    public function destroy(ChannelTemplate $template): JsonResponse
    {
        $this->templates->delete($template);

        return ApiResponse::success(null, 'Template removed.');
    }

    public function sync(ChannelAccount $account): JsonResponse
    {
        try {
            $result = $this->templates->syncFromMeta($account);
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 422);
        }

        return ApiResponse::success($result, "Synced {$result['synced']} templates from Meta.");
    }
}
