<?php

namespace App\Http\Controllers\Admin\Queue;

use App\Http\Controllers\Admin\Queue\Concerns\AuthorizesQueueAdmin;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\Queue\UpdateQueueScheduleRequest;
use App\Models\QueueScheduleSetting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QueueScheduleController extends Controller
{
    use AuthorizesQueueAdmin;

    public function index(Request $request): JsonResponse
    {
        $this->ensureQueueAdmin($request);

        return response()->json(['success' => true, 'data' => QueueScheduleSetting::query()->latest()->paginate(20)]);
    }

    public function update(UpdateQueueScheduleRequest $request, QueueScheduleSetting $schedule): JsonResponse
    {
        $schedule->update($request->validated());

        return response()->json(['success' => true, 'message' => 'Schedule preference updated.', 'data' => $schedule->refresh()]);
    }
}
