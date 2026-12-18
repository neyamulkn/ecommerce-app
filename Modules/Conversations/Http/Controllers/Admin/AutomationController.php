<?php

namespace Modules\Conversations\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Conversations\Http\Requests\AutomationRequest;
use Modules\Conversations\Models\ConversationAutomation;

class AutomationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $automations = ConversationAutomation::query()
            ->with('creator:id,name')
            ->withCount(['logs', 'logs as successful_runs' => fn ($query) => $query->where('status', 'success')])
            ->when($request->filled('trigger'), fn ($query) => $query->where('trigger', $request->string('trigger')))
            ->when($request->has('is_active'), fn ($query) => $query->where('is_active', $request->boolean('is_active')))
            ->orderBy('priority')
            ->paginate(min($request->integer('per_page', 20), 100));

        return ApiResponse::paginated($automations, $automations->items());
    }

    public function store(AutomationRequest $request): JsonResponse
    {
        $automation = ConversationAutomation::create([
            ...$request->validated(),
            'created_by' => $request->user()?->id,
            'updated_by' => $request->user()?->id,
        ]);

        return ApiResponse::success($automation, 'Automation created.', 201);
    }

    public function update(AutomationRequest $request, ConversationAutomation $automation): JsonResponse
    {
        $automation->update([...$request->validated(), 'updated_by' => $request->user()?->id]);

        return ApiResponse::success($automation->refresh(), 'Automation updated.');
    }

    public function toggle(ConversationAutomation $automation): JsonResponse
    {
        $automation->update(['is_active' => ! $automation->is_active, 'updated_by' => request()->user()?->id]);

        return ApiResponse::success($automation->refresh(), $automation->is_active ? 'Automation enabled.' : 'Automation disabled.');
    }

    public function destroy(ConversationAutomation $automation): JsonResponse
    {
        $automation->delete();

        return ApiResponse::success(null, 'Automation deleted.');
    }
}
