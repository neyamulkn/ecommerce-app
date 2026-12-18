<?php

namespace Modules\Conversations\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Modules\Conversations\Models\ConversationTeam;

class TeamController extends Controller
{
    public function index(): JsonResponse
    {
        $teams = ConversationTeam::query()->with(['members:id,name,email', 'manager:id,name,email'])->orderBy('name')->get();

        return ApiResponse::success($teams);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:150',
            'description' => 'nullable|string|max:500',
            'is_active' => 'sometimes|boolean',
            'manager_id' => ['nullable', Rule::exists('users', 'id')->where('user_type', 'admin')->where('status', 'active')],
            'member_ids' => 'sometimes|array',
            'member_ids.*' => [Rule::exists('users', 'id')->where('user_type', 'admin')->where('status', 'active')],
            'member_statuses' => 'sometimes|array',
            'member_statuses.*' => 'in:available,offline,on_leave',
        ]);

        $team = ConversationTeam::create(collect($data)->except(['member_ids', 'member_statuses'])->all());

        if (! empty($data['member_ids'])) {
            $team->members()->sync($this->memberSyncPayload($data));
        }

        return ApiResponse::success($team->load(['members:id,name,email', 'manager:id,name,email']), 'Team created.', 201);
    }

    public function update(Request $request, ConversationTeam $team): JsonResponse
    {
        $data = $request->validate([
            'name' => 'sometimes|required|string|max:150',
            'description' => 'nullable|string|max:500',
            'is_active' => 'sometimes|boolean',
            'manager_id' => ['nullable', Rule::exists('users', 'id')->where('user_type', 'admin')->where('status', 'active')],
            'member_ids' => 'sometimes|array',
            'member_ids.*' => [Rule::exists('users', 'id')->where('user_type', 'admin')->where('status', 'active')],
            'member_statuses' => 'sometimes|array',
            'member_statuses.*' => 'in:available,offline,on_leave',
        ]);

        $team->update(collect($data)->except(['member_ids', 'member_statuses'])->all());

        if (array_key_exists('member_ids', $data)) {
            $team->members()->sync($this->memberSyncPayload($data));
        }

        return ApiResponse::success($team->refresh()->load(['members:id,name,email', 'manager:id,name,email']), 'Team updated.');
    }

    public function destroy(ConversationTeam $team): JsonResponse
    {
        $team->delete();

        return ApiResponse::success(null, 'Team deleted.');
    }

    private function memberSyncPayload(array $data): array
    {
        $statuses = $data['member_statuses'] ?? [];

        return collect($data['member_ids'] ?? [])->mapWithKeys(fn (int $memberId): array => [
            $memberId => ['assignment_status' => $statuses[$memberId] ?? 'available'],
        ])->all();
    }
}
