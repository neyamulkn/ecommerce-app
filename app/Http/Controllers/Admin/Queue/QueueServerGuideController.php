<?php

namespace App\Http\Controllers\Admin\Queue;

use App\Http\Controllers\Admin\Queue\Concerns\AuthorizesQueueAdmin;
use App\Http\Controllers\Controller;
use App\Services\Queue\QueueConnectionService;
use App\Services\Queue\QueueServerControlService;
use App\Services\Queue\QueueSupervisorConfigService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class QueueServerGuideController extends Controller
{
    use AuthorizesQueueAdmin;

    public function index(
        Request $request,
        QueueSupervisorConfigService $service,
        QueueServerControlService $control,
        QueueConnectionService $connections,
    ): JsonResponse {
        $this->ensureQueueAdmin($request);

        return response()->json([
            'success' => true,
            'data' => [
                'server_control_enabled' => $control->enabled(),
                'connection_options' => $connections->options(),
                'environment' => $service->environment(),
                'commands' => $service->commands(),
                'scheduled_tasks' => $service->scheduledTasks(
                    $request->integer('schedule_page', 1),
                    $request->integer('schedule_per_page', 10),
                ),
                'supervisor' => $service->supervisor($request->query()),
                'horizon' => $service->horizonSuggestion(),
            ],
        ]);
    }

    public function runAction(Request $request, QueueServerControlService $service): JsonResponse
    {
        $this->ensureQueueAdmin($request);
        $validated = $request->validate([
            'action' => ['required', 'string'],
            'password' => ['required', 'string'],
            'confirm' => ['accepted'],
        ]);

        abort_unless(Hash::check($validated['password'], $request->user()->password), 403, 'Password confirmation failed.');

        $log = $service->run($validated['action'], $request->user(), $request);

        return response()->json(['success' => $log->status === 'success', 'message' => 'Queue server action processed.', 'data' => $log]);
    }
}
