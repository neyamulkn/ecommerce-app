<?php

namespace App\Http\Controllers\Admin\Queue;

use App\Http\Controllers\Admin\Queue\Concerns\AuthorizesQueueAdmin;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\Queue\RetryFailedQueueJobRequest;
use App\Services\Queue\FailedQueueJobRetryService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class QueueFailedJobController extends Controller
{
    use AuthorizesQueueAdmin;

    public function index(Request $request): JsonResponse
    {
        $this->ensureQueueAdmin($request);

        if (! Schema::hasTable('failed_jobs')) {
            return response()->json(['success' => true, 'data' => []]);
        }

        $query = DB::table('failed_jobs')->latest('failed_at');

        foreach (['queue', 'connection'] as $column) {
            if ($request->filled($column)) {
                $query->where($column, 'like', '%' . $request->query($column) . '%');
            }
        }

        if ($request->filled('exception')) {
            $query->where('exception', 'like', '%' . $request->query('exception') . '%');
        }

        return response()->json(['success' => true, 'data' => $query->paginate((int) $request->query('per_page', 20))]);
    }

    public function retry(RetryFailedQueueJobRequest $request, string $id, FailedQueueJobRetryService $service): JsonResponse
    {
        $validated = $request->validated();
        $output = $service->retry(
            $id,
            $validated['connection'] ?? null,
            $validated['queue'] ?? null,
        );

        return response()->json(['success' => true, 'message' => 'Failed job retry was requested.', 'data' => $output]);
    }

    public function retrySelected(Request $request): JsonResponse
    {
        $this->ensureQueueAdmin($request);
        $validated = $request->validate(['ids' => ['required', 'array'], 'ids.*' => ['string']]);
        Artisan::call('queue:retry', ['id' => $validated['ids']]);

        return response()->json(['success' => true, 'message' => 'Selected failed jobs retry was requested.', 'data' => trim(Artisan::output())]);
    }

    public function retryAll(Request $request): JsonResponse
    {
        $this->ensureQueueAdmin($request);
        Artisan::call('queue:retry', ['id' => ['all']]);

        return response()->json(['success' => true, 'message' => 'All failed jobs retry was requested.', 'data' => trim(Artisan::output())]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $this->ensureQueueAdmin($request);
        Artisan::call('queue:forget', ['id' => $id]);

        return response()->json(['success' => true, 'message' => 'Failed job deleted.', 'data' => trim(Artisan::output())]);
    }

    public function destroySelected(Request $request): JsonResponse
    {
        $this->ensureQueueAdmin($request);
        $validated = $request->validate(['ids' => ['required', 'array'], 'ids.*' => ['string']]);

        foreach ($validated['ids'] as $id) {
            Artisan::call('queue:forget', ['id' => $id]);
        }

        return response()->json(['success' => true, 'message' => 'Selected failed jobs deleted.']);
    }

    public function flush(Request $request): JsonResponse
    {
        $this->ensureQueueAdmin($request);
        Artisan::call('queue:flush');

        return response()->json(['success' => true, 'message' => 'All failed jobs cleared.', 'data' => trim(Artisan::output())]);
    }
}
