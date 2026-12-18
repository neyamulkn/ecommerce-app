<?php

namespace Modules\Conversations\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\SettingOption;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Modules\Conversations\Http\Requests\LabelRequest;
use Modules\Conversations\Services\LabelService;

class LabelController extends Controller
{
    private const MODULE = 'conversations';

    private const GROUP = 'labels';

    public function __construct(private readonly LabelService $labels)
    {
    }

    public function index(): JsonResponse
    {
        $labels = SettingOption::query()
            ->forModule(self::MODULE)
            ->forGroup(self::GROUP)
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get(['id', 'key', 'name', 'color', 'sort_order', 'is_system']);

        return ApiResponse::success($labels);
    }

    public function store(LabelRequest $request): JsonResponse
    {
        $label = $this->labels->create($request->validated(), $request->user()?->id);

        return ApiResponse::success($label, 'Label created.', 201);
    }

    public function update(LabelRequest $request, SettingOption $label): JsonResponse
    {
        $this->ensureModuleLabel($label);

        return ApiResponse::success(
            $this->labels->update($label, $request->validated(), $request->user()?->id),
            'Label updated.'
        );
    }

    public function destroy(SettingOption $label): JsonResponse
    {
        $this->ensureModuleLabel($label);

        if ($label->is_system) {
            return ApiResponse::error('System labels cannot be removed.', 422);
        }

        $label->delete();

        return ApiResponse::success(null, 'Label removed.');
    }

    private function ensureModuleLabel(SettingOption $label): void
    {
        abort_unless($label->module === self::MODULE && $label->group === self::GROUP, 404);
    }
}
