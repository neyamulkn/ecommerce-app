<?php

namespace App\Http\Controllers\Admin\Queue;

use App\Http\Controllers\Admin\Queue\Concerns\AuthorizesQueueAdmin;
use App\Http\Controllers\Controller;
use App\Services\Queue\QueueWorkerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QueueWorkerController extends Controller
{
    use AuthorizesQueueAdmin;

    public function index(Request $request, QueueWorkerService $service): JsonResponse
    {
        $this->ensureQueueAdmin($request);

        return response()->json(['success' => true, 'data' => $service->workers()]);
    }
}
