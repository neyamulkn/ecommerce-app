<?php

namespace App\Jobs;

use App\Models\Media;
use App\Models\MediaFolder;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Foundation\Queue\Queueable;

class MoveMediaSelectionToStorageProfileJob implements ShouldQueue
{
    use Queueable;

    private const BATCH_SIZE = 500;

    public int $tries = 3;

    public int $timeout = 120;

    public function __construct(
        public readonly array $mediaIds,
        public readonly array $folderIds,
        public readonly int $targetProfileId,
        public readonly int $requestedBy,
        public readonly bool $canViewAll = false,
        public readonly int $afterId = 0,
        public readonly ?array $resolvedFolderIds = null,
    ) {}

    public function handle(): void
    {
        $folderIds = $this->resolvedFolderIds ?? $this->descendantFolderIds($this->folderIds);

        $media = Media::query()
            ->where('library_visible', true)
            ->where('storage_profile_id', '!=', $this->targetProfileId)
            ->where('id', '>', $this->afterId)
            ->when(! $this->canViewAll, fn (Builder $query) => $query->where(
                fn (Builder $query) => $query
                    ->where('uploaded_by', $this->requestedBy)
                    ->orWhere('owner_user_id', $this->requestedBy),
            ))
            ->where(function (Builder $query) use ($folderIds): void {
                $query->whereIn('id', $this->mediaIds);

                if ($folderIds !== []) {
                    $query->orWhereIn('folder_id', $folderIds);
                }
            })
            ->select(['id'])
            ->orderBy('id')
            ->limit(self::BATCH_SIZE)
            ->get();

        $media->each(fn (Media $item) => MoveMediaToStorageProfileJob::dispatch(
            $item->id,
            $this->targetProfileId,
            $this->requestedBy,
        ));

        if ($media->count() === self::BATCH_SIZE) {
            $continuation = new self(
                $this->mediaIds,
                $this->folderIds,
                $this->targetProfileId,
                $this->requestedBy,
                $this->canViewAll,
                (int) $media->last()->id,
                $folderIds,
            );

            if ($this->connection) {
                $continuation->onConnection($this->connection);
            }

            if ($this->queue) {
                $continuation->onQueue($this->queue);
            }

            dispatch($continuation);
        }
    }

    private function descendantFolderIds(array $selectedFolderIds): array
    {
        $allIds = collect($selectedFolderIds)->map(fn ($id) => (int) $id)->unique()->values();
        $frontier = $allIds;

        while ($frontier->isNotEmpty()) {
            $children = MediaFolder::query()
                ->whereIn('parent_id', $frontier)
                ->when(! $this->canViewAll, fn (Builder $query) => $query->where('owner_user_id', $this->requestedBy))
                ->pluck('id')
                ->map(fn ($id) => (int) $id)
                ->diff($allIds)
                ->values();

            if ($children->isEmpty()) {
                break;
            }

            $allIds = $allIds->merge($children)->unique()->values();
            $frontier = $children;
        }

        return $allIds->all();
    }
}
