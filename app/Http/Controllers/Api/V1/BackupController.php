<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Backup\StoreBackupRequest;
use App\Http\Resources\BackupLogResource;
use App\Http\Resources\BackupResource;
use App\Jobs\CreateBackupJob;
use App\Models\Backup;
use App\Services\Backup\BackupLogService;
use App\Services\Backup\BackupManagerService;
use App\Services\Backup\BackupRestoreService;
use App\Services\Queue\QueueDispatchService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Throwable;

class BackupController extends Controller
{
    public function __construct(
        protected BackupManagerService $backupManagerService,
        protected BackupRestoreService $backupRestoreService,
        protected BackupLogService $backupLogService
    ) {}

    public function index(Request $request): JsonResponse
    {
        $this->ensurePermission($request, 'backup-view');

        $perPage = max(1, min(50, (int) $request->query('per_page', 15)));
        $query = Backup::query()->with('creator:id,name')->latest();

        if ($request->filled('search')) {
            $search = trim((string) $request->query('search'));
            $query->where(function ($builder) use ($search): void {
                $builder->where('name', 'like', "%{$search}%")
                    ->orWhere('note', 'like', "%{$search}%");
            });
        }

        if ($request->filled('status')) {
            $query->where('status', $request->query('status'));
        }

        if ($request->filled('type')) {
            $query->where('type', $request->query('type'));
        }

        return response()->json([
            'success' => true,
            'data' => [
                'dashboard' => $this->backupManagerService->dashboard(),
                'backups' => BackupResource::collection($query->paginate($perPage)),
            ],
        ]);
    }

    public function store(StoreBackupRequest $request): JsonResponse
    {
        $this->ensurePermission($request, 'backup-create');
        $validated = $request->validated();

        try {
            if ($this->backupManagerService->shouldProcessInline($validated['type'])) {
                $backup = $this->backupManagerService->createBackup(
                    $validated['type'],
                    $validated['note'] ?? null,
                    $request->user(),
                    $request
                );

                $message = $this->backupManagerService->shouldQueueBackup($validated['type'])
                    ? 'Backup created successfully using direct processing because background queue is not configured.'
                    : 'Backup created successfully. Download is starting.';

                return response()->json([
                    'success' => true,
                    'message' => $message,
                    'data' => [
                        'backup' => new BackupResource($backup->load('creator')),
                        'status' => $backup->status,
                        'download_ready' => true,
                    ],
                ], 201);
            }

            $backup = $this->backupManagerService->createPendingBackup(
                $validated['type'],
                $validated['note'] ?? null,
                $request->user(),
                $request
            );

            try {
                QueueDispatchService::dispatch(
                    feature: 'backups',
                    job: new CreateBackupJob($backup->id),
                    createdBy: $request->user()?->id,
                );
                $backup->refresh();
            } catch (Throwable) {
                $backup = $this->backupManagerService->runPendingBackup($backup, $request->user());

                return response()->json([
                    'success' => true,
                    'message' => 'Backup created successfully using direct processing because queue dispatch failed.',
                    'data' => [
                        'backup' => new BackupResource($backup->load('creator')),
                        'status' => $backup->status,
                        'download_ready' => true,
                    ],
                ], 201);
            }

            $completed = $backup->status === 'success';

            return response()->json([
                'success' => true,
                'message' => $completed ? 'Backup completed successfully.' : 'Backup queued successfully. It will run in the background.',
                'data' => [
                    'backup' => new BackupResource($backup->load('creator')),
                    'status' => $backup->status,
                    'download_ready' => $completed,
                ],
            ], 201);
        } catch (Throwable $exception) {
            return response()->json([
                'success' => false,
                'message' => $exception->getMessage(),
            ], 422);
        }
    }

    public function show(Request $request, Backup $backup): JsonResponse
    {
        $this->ensurePermission($request, 'backup-view');

        return response()->json([
            'success' => true,
            'data' => new BackupResource($backup->load('creator')),
        ]);
    }

    public function download(Request $request, Backup $backup): BinaryFileResponse|JsonResponse
    {
        $this->ensurePermission($request, 'backup-download');

        try {
            $path = $this->backupManagerService->absolutePath($backup);
            $this->backupLogService->record($backup, 'downloaded', 'Backup downloaded.', $request->user(), $request);

            return response()->download($path, $backup->name.'.'.pathinfo($path, PATHINFO_EXTENSION));
        } catch (Throwable $exception) {
            return response()->json([
                'success' => false,
                'message' => $exception->getMessage(),
            ], 422);
        }
    }

    public function destroy(Request $request, Backup $backup): JsonResponse
    {
        $this->ensurePermission($request, 'backup-delete');

        try {
            $this->backupManagerService->deleteBackup($backup, $request->user(), $request);

            return response()->json([
                'success' => true,
                'message' => 'Backup deleted successfully.',
            ]);
        } catch (Throwable $exception) {
            return response()->json([
                'success' => false,
                'message' => $exception->getMessage(),
            ], 422);
        }
    }

    public function cancel(Request $request, Backup $backup): JsonResponse
    {
        $this->ensurePermission($request, 'backup-cancel');

        try {
            $backup = $this->backupManagerService->cancelBackup($backup, $request->user(), $request);

            return response()->json([
                'success' => true,
                'message' => $backup->status === 'canceled'
                    ? 'Backup canceled successfully.'
                    : 'Backup cancellation requested.',
                'data' => new BackupResource($backup->load('creator')),
            ]);
        } catch (Throwable $exception) {
            return response()->json([
                'success' => false,
                'message' => $exception->getMessage(),
            ], 422);
        }
    }

    public function restore(Request $request, Backup $backup): JsonResponse
    {
        $this->ensurePermission($request, 'backup-restore');

        $request->validate([
            'confirm' => ['accepted'],
        ]);

        try {
            $safetyBackup = $this->backupRestoreService->restoreDatabase($backup, $request->user(), $request);

            return response()->json([
                'success' => true,
                'message' => 'Backup restored successfully.',
                'data' => [
                    'safety_backup' => new BackupResource($safetyBackup),
                ],
            ]);
        } catch (Throwable $exception) {
            return response()->json([
                'success' => false,
                'message' => $exception->getMessage(),
            ], 422);
        }
    }

    public function logs(Request $request, Backup $backup): JsonResponse
    {
        $this->ensurePermission($request, 'backup-view');

        $perPage = max(1, min(50, (int) $request->query('per_page', 15)));

        return response()->json([
            'success' => true,
            'data' => BackupLogResource::collection($backup->logs()->with('user')->latest()->paginate($perPage)),
        ]);
    }

    protected function ensurePermission(Request $request, string $permission): void
    {
        $user = $request->user();

        abort_unless($user && ($user->isSuperAdmin() || $user->hasPermission($permission)), 403, 'You do not have permission to manage backups.');
    }
}
