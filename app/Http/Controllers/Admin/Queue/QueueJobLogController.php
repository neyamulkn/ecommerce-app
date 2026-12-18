<?php

namespace App\Http\Controllers\Admin\Queue;

use App\Http\Controllers\Admin\Queue\Concerns\AuthorizesQueueAdmin;
use App\Http\Controllers\Controller;
use App\Models\QueueJobLog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QueueJobLogController extends Controller
{
    use AuthorizesQueueAdmin;

    public function index(Request $request): JsonResponse
    {
        $this->ensureQueueAdmin($request);
        $query = QueueJobLog::query()->latest();

        foreach (['status', 'feature_key', 'queue_name', 'queue_connection'] as $field) {
            if ($request->filled($field)) {
                $query->where($field, $request->query($field));
            }
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->query('search'));
            $query->where(fn ($builder) => $builder
                ->where('job_name', 'like', "%{$search}%")
                ->orWhere('error_message', 'like', "%{$search}%"));
        }

        return response()->json(['success' => true, 'data' => $query->paginate((int) $request->query('per_page', 20))]);
    }
}
