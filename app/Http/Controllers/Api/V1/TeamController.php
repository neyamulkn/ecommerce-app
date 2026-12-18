<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Team;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class TeamController extends Controller
{
    public function index(): JsonResponse
    {
        $teams = Team::query()->with(['members:id,name,email', 'leader:id,name,email'])->orderBy('name')->get();

        return ApiResponse::success($teams);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:150',
            'description' => 'nullable|string|max:500',
            'leader_id' => ['nullable', Rule::exists('users', 'id')->where('user_type', 'admin')],
            'branch_name' => 'nullable|string|max:150',
            'applicable_modules' => 'sometimes|array',
            'applicable_modules.*' => 'string|max:100',
            'is_active' => 'sometimes|boolean',
            'member_ids' => 'sometimes|array',
            'member_ids.*' => [Rule::exists('users', 'id')->where('user_type', 'admin')],
        ]);

        $this->authorizeMemberAssignment($request, $data);

        $team = Team::create(collect($data)->except(['member_ids'])->all());

        if (! empty($data['member_ids'])) {
            $team->members()->sync($data['member_ids']);
        }

        return ApiResponse::success($team->load(['members:id,name,email', 'leader:id,name,email']), 'Team created.', 201);
    }

    public function show(Team $team): JsonResponse
    {
        return ApiResponse::success($team->load(['members:id,name,email', 'leader:id,name,email']));
    }

    public function update(Request $request, Team $team): JsonResponse
    {
        $data = $request->validate([
            'name' => 'sometimes|required|string|max:150',
            'description' => 'nullable|string|max:500',
            'leader_id' => ['nullable', Rule::exists('users', 'id')->where('user_type', 'admin')],
            'branch_name' => 'nullable|string|max:150',
            'applicable_modules' => 'sometimes|array',
            'applicable_modules.*' => 'string|max:100',
            'is_active' => 'sometimes|boolean',
            'member_ids' => 'sometimes|array',
            'member_ids.*' => [Rule::exists('users', 'id')->where('user_type', 'admin')],
        ]);

        $this->authorizeMemberAssignment($request, $data);

        $team->update(collect($data)->except(['member_ids'])->all());

        if (array_key_exists('member_ids', $data)) {
            $team->members()->sync($data['member_ids']);
        }

        return ApiResponse::success($team->refresh()->load(['members:id,name,email', 'leader:id,name,email']), 'Team updated.');
    }

    public function destroy(Team $team): JsonResponse
    {
        $team->delete();

        return ApiResponse::success(null, 'Team deleted.');
    }

    private function authorizeMemberAssignment(Request $request, array $data): void
    {
        $changesAssignment = array_key_exists('leader_id', $data)
            || array_key_exists('member_ids', $data);

        abort_if(
            $changesAssignment && ! $request->user()?->hasPermission('team-assign-members'),
            403,
            'You do not have permission to assign team members.'
        );
    }
}
