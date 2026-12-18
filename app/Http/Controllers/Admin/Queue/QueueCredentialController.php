<?php

namespace App\Http\Controllers\Admin\Queue;

use App\Http\Controllers\Admin\Queue\Concerns\AuthorizesQueueAdmin;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\Queue\QueueCredentialRequest;
use App\Services\Queue\QueueCredentialService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QueueCredentialController extends Controller
{
    use AuthorizesQueueAdmin;

    public function index(Request $request, QueueCredentialService $service): JsonResponse
    {
        $this->ensureQueueAdmin($request);

        return response()->json(['success' => true, 'data' => $service->list()]);
    }

    public function update(QueueCredentialRequest $request, QueueCredentialService $service): JsonResponse
    {
        $validated = $request->validated();
        $service->update($validated['provider'], $validated['settings'] ?? [], $validated['secrets'] ?? []);

        return response()->json(['success' => true, 'message' => 'Provider settings saved with secrets encrypted.']);
    }

    public function test(QueueCredentialRequest $request, QueueCredentialService $service): JsonResponse
    {
        $result = $service->test($request->validated('provider'));

        return response()->json(['success' => true, 'message' => $result['message'], 'data' => $result]);
    }
}
