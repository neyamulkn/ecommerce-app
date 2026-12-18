<?php

namespace App\Http\Controllers\Admin\Queue;

use App\Http\Controllers\Admin\Queue\Concerns\AuthorizesQueueAdmin;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class QueueBatchController extends Controller
{
    use AuthorizesQueueAdmin;

    public function index(Request $request): JsonResponse
    {
        $this->ensureQueueAdmin($request);

        if (! Schema::hasTable('job_batches')) {
            return response()->json(['success' => true, 'data' => []]);
        }

        $batches = DB::table('job_batches')
            ->latest('created_at')
            ->paginate((int) $request->query('per_page', 20));

        return response()->json(['success' => true, 'data' => $batches]);
    }

    public function cancel(Request $request, string $id): JsonResponse
    {
        $this->ensureQueueAdmin($request);
        $batch = Bus::findBatch($id);

        abort_unless($batch, 404, 'Batch was not found.');
        $batch->cancel();

        return response()->json(['success' => true, 'message' => 'Batch cancellation requested.']);
    }
}
