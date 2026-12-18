<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Jobs\MoveMediaSelectionToStorageProfileJob;
use App\Models\Media;
use App\Models\MediaActivityLog;
use App\Models\MediaFolder;
use App\Models\MediaStorageProfile;
use App\Models\User;
use App\Services\MediaAccessService;
use App\Services\MediaService;
use App\Support\MediaStorage;
use App\Support\TimezoneDateTime;
use Illuminate\Database\QueryException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class MediaController extends Controller
{
    private const MANAGED_IMAGE_DIR = 'upload/images';

    private const MANAGED_VIDEO_DIR = 'upload/videos';

    public function __construct(
        private readonly MediaAccessService $mediaAccess,
        private readonly MediaService $mediaService,
    ) {}

    public function index(Request $request)
    {
        $user = $request->user();
        abort_unless(
            $user && ($this->mediaAccess->canViewAll($user) || $this->mediaAccess->canViewOwn($user)),
            403,
        );

        $perPage = min(96, max(1, (int) $request->get('perPage', 12)));
        $page = max(1, (int) $request->get('page', 1));
        $offset = ($page - 1) * $perPage;
        $search = $request->get('search');
        $sortBy = $request->get('sortBy', 'newest');
        $folderId = $request->filled('folder_id') ? $request->integer('folder_id') : null;
        if ($folderId) {
            $requestedFolder = MediaFolder::query()->findOrFail($folderId);
            abort_unless($this->mediaAccess->canAccessFolder($requestedFolder, $user), 403);
        }
        $fileType = $request->get('file_type', 'all');
        $altStatus = $request->get('alt_status', 'all');
        $dateFrom = $request->get('date_from');
        $dateTo = $request->get('date_to');
        $minSizeKb = $request->filled('min_size_kb') ? (int) $request->get('min_size_kb') : null;
        $maxSizeKb = $request->filled('max_size_kb') ? (int) $request->get('max_size_kb') : null;
        $favoriteStatus = $request->get('favorite_status', 'all');
        $trashStatus = $request->get('trash_status', 'active');
        $duplicateStatus = $request->get('duplicate_status', 'all');
        $ownerScope = $request->get('owner_scope', 'all');

        $query = $this->mediaAccess
            ->applyLibraryScope(Media::query(), $user)
            ->where('folder_id', $folderId);
        if ($trashStatus === 'trash') {
            $query->onlyTrashed();
        } elseif ($trashStatus === 'all') {
            $query->withTrashed();
        }

        $folderQuery = $this->mediaAccess
            ->applyFolderScope(MediaFolder::query(), $user)
            ->where('parent_id', $folderId)
            ->withCount([
                'media' => fn ($query) => $this->applyMediaTypeFilter(
                    $this->mediaAccess->applyLibraryScope($query, $user),
                    $fileType,
                ),
                'children' => fn ($query) => $this->mediaAccess->applyFolderScope($query, $user),
            ]);

        if ($trashStatus === 'trash') {
            $folderQuery->whereRaw('1 = 0');
        }

        if ($search) {
            $fullTextSearch = $this->fullTextSearchQuery((string) $search);

            if ($fullTextSearch && DB::connection()->getDriverName() === 'mysql') {
                $query->whereFullText(
                    ['original_name', 'title', 'alt_text', 'caption', 'description'],
                    $fullTextSearch,
                    ['mode' => 'boolean'],
                );
            } else {
                $likeSearch = '%'.addcslashes((string) $search, '\\%_').'%';
                $query->where(function ($query) use ($likeSearch) {
                    $query->where('original_name', 'like', $likeSearch)
                        ->orWhere('title', 'like', $likeSearch)
                        ->orWhere('alt_text', 'like', $likeSearch)
                        ->orWhere('caption', 'like', $likeSearch)
                        ->orWhere('description', 'like', $likeSearch);
                });
            }

            $folderSearch = '%'.addcslashes((string) $search, '\\%_').'%';
            $folderQuery->where('name', 'like', $folderSearch);
        }

        $this->applyMediaTypeFilter($query, $fileType);

        if ($ownerScope === 'mine') {
            $query->where('uploaded_by', $request->user()?->id);
        }

        if ($favoriteStatus === 'favorite') {
            $query->where('is_favorite', true);
        } elseif ($favoriteStatus === 'not_favorite') {
            $query->where('is_favorite', false);
        }

        if ($duplicateStatus === 'duplicates') {
            $duplicateChecksums = $this->mediaAccess
                ->applyLibraryScope(Media::query(), $user)
                ->select('checksum')
                ->whereNotNull('checksum')
                ->groupBy('checksum')
                ->havingRaw('COUNT(*) > 1');

            $query->whereIn('checksum', $duplicateChecksums);
        }

        if ($altStatus === 'missing') {
            $query->where(function ($query) {
                $query->whereNull('alt_text')->orWhere('alt_text', '');
            });
        } elseif ($altStatus === 'filled') {
            $query->whereNotNull('alt_text')->where('alt_text', '!=', '');
        }

        if ($dateFrom) {
            $query->where('created_at', '>=', TimezoneDateTime::startOfDay($dateFrom));
        }

        if ($dateTo) {
            $query->where('created_at', '<=', TimezoneDateTime::endOfDay($dateTo));
        }

        if ($minSizeKb !== null) {
            $query->where('size_bytes', '>=', $minSizeKb * 1024);
        }

        if ($maxSizeKb !== null) {
            $query->where('size_bytes', '<=', $maxSizeKb * 1024);
        }

        $folderTotal = (clone $folderQuery)->count();
        $mediaTotal = (clone $query)->count();

        switch ($sortBy) {
            case 'oldest': $query->orderBy('created_at', 'asc');
                break;
            case 'largest': $query->orderByRaw('size_bytes IS NULL asc')->orderBy('size_bytes', 'desc');
                break;
            case 'smallest': $query->orderByRaw('size_bytes IS NULL asc')->orderBy('size_bytes', 'asc');
                break;
            default: $query->orderBy('created_at', 'desc');
                break;
        }

        $folderLimit = $offset < $folderTotal ? min($perPage, $folderTotal - $offset) : 0;
        $folderPage = $folderLimit > 0
            ? (clone $folderQuery)->orderBy('name')->skip($offset)->take($folderLimit)->get()
            : collect();
        $folders = $folderPage;

        if ($folderPage->isNotEmpty()) {
            $folderCounts = $this->mediaAccess
                ->applyFolderScope(MediaFolder::query(), $user)
                ->select(['id', 'parent_id'])
                ->withCount([
                    'media' => fn ($query) => $this->applyMediaTypeFilter(
                        $this->mediaAccess->applyLibraryScope($query, $user),
                        $fileType,
                    ),
                ])
                ->get();
            $folders = $this->attachFolderCounts($folderPage, $folderCounts);
        }

        $imageLimit = $perPage - $folders->count();
        $imageOffset = max(0, $offset - $folderTotal);
        $images = $imageLimit > 0
            ? $query
                ->select($this->mediaListColumns())
                ->skip($imageOffset)
                ->take($imageLimit)
                ->get()
            : collect();
        $total = $folderTotal + $mediaTotal;
        $shownCount = $folders->count() + $images->count();
        $lastPage = max(1, (int) ceil($total / $perPage));

        $activeStorageProfile = MediaStorage::defaultProfile();
        $storageProfiles = $user->hasPermission('media-move')
            ? $this->migrationTargetProfiles()
            : collect();

        return response()->json([
            'images' => $images,
            'folders' => $folders,
            'folder' => $folderId ? MediaFolder::find($folderId) : null,
            'breadcrumbs' => $this->breadcrumbs($folderId),
            'total' => $total,
            'folderTotal' => $folderTotal,
            'mediaTotal' => $mediaTotal,
            'hasMore' => $page < $lastPage,
            'currentPage' => $page,
            'lastPage' => $lastPage,
            'from' => $total > 0 ? $offset + 1 : 0,
            'to' => $total > 0 ? min($offset + $shownCount, $total) : 0,
            'active_storage_profile_id' => $activeStorageProfile->id,
            'storage_profiles' => $storageProfiles,
            'stats' => $request->boolean('include_stats') ? $this->mediaStats($user) : null,
        ]);
    }

    // Multi-file upload
    public function store(Request $request)
    {
        $settings = MediaStorage::settings();
        $upload = $settings['upload'] ?? [];
        $requestedFileType = $request->get('file_type', 'all');
        $request->validate([
            'files' => 'required|array|min:1',
            'folder_id' => 'nullable|exists:media_folders,id',
            'folder_name' => 'nullable|string|max:255',
            'file_type' => 'nullable|in:all,image,svg,video,audio,document,archive',
            'files.*' => 'required|file',
            'owner_user_id' => 'nullable|integer|exists:users,id',
            'storage_profile_id' => 'nullable|integer|exists:media_storage_profiles,id',
            'visibility' => 'nullable|in:public,private',
            'library_visible' => 'nullable|boolean',
        ]);

        $user = $request->user();
        abort_unless($user?->hasPermission('media-upload'), 403);
        $ownerUserId = $request->integer('owner_user_id') ?: $user->id;

        if ($ownerUserId !== (int) $user->id) {
            abort_unless($this->mediaAccess->canViewAll($user), 403);
        }

        foreach ($request->file('files', []) as $file) {
            $this->validateMediaUpload($file, $requestedFileType, $upload);
        }

        $folderId = $this->uploadFolderId($request);
        if ($folderId) {
            $folder = MediaFolder::query()->findOrFail($folderId);
            abort_unless($this->mediaAccess->canAccessFolder($folder, $user), 403);
            abort_if((int) $folder->owner_user_id !== $ownerUserId, 422, 'The selected folder does not belong to the media owner.');
        }

        $uploaded = collect($request->file('files'))->map(function ($file) use ($request, $user, $ownerUserId, $folderId) {
            $context = [
                'uploaded_by' => $user->id,
                'owner_user_id' => $ownerUserId,
                'folder_id' => $folderId,
                'visibility' => $request->input('visibility', 'public'),
                'library_visible' => $request->boolean('library_visible', false),
            ];

            if ($request->filled('storage_profile_id')) {
                $context['storage_profile_id'] = $request->integer('storage_profile_id');
            }

            $media = $this->mediaService->upload($file, $context);
            $this->logMediaActivity('uploaded', $media, [
                'name' => $media->original_name,
                'folder_id' => $folderId,
                'duplicate_count' => $this->duplicateCount($media),
            ]);

            return [
                'media_id' => $media->id,
                'path' => $media->path,
                'url' => $media->url,
                'image' => $media,
            ];
        })->values();

        return response()->json($uploaded);
    }

    public function destroy(Request $request, $id)
    {
        $media = Media::findOrFail($id);
        $user = $request->user();
        $isOwner = $user && $this->mediaAccess->canAccess($media, $user);
        $isRecentOwnerUpload = $isOwner && $media->created_at?->gte(now()->subMinutes(5));
        $canDeleteOwn = $isOwner && $user?->hasPermission('media-delete_own');
        $canDeleteAll = $user?->hasPermission('media-delete_all');

        if (! $isRecentOwnerUpload && ! $canDeleteOwn && ! $canDeleteAll) {
            return response()->json([
                'message' => 'You can only delete your recent uploads.',
            ], 403);
        }

        $media->delete();
        $this->logMediaActivity('trashed', $media, ['name' => $media->original_name]);

        return response()->json(['message' => 'Moved to trash']);
    }

    public function update(Request $request, Media $media)
    {
        $user = $request->user();
        abort_unless(
            $user
                && $user->hasPermission('media-edit')
                && $this->mediaAccess->canAccess($media, $user),
            403,
        );

        $validated = $request->validate([
            'title' => 'nullable|string|max:255',
            'alt_text' => 'nullable|string|max:255',
            'caption' => 'nullable|string|max:255',
            'description' => 'nullable|string|max:5000',
        ]);

        if (array_key_exists('title', $validated)) {
            $validated['title'] = $this->normalizeMediaDisplayTitle($validated['title'], $media);
        }

        $media->update($validated);
        $this->logMediaActivity('metadata_updated', $media, ['name' => $media->original_name]);

        return response()->json(['image' => $media->fresh()]);
    }

    public function storeFolder(Request $request)
    {
        $user = $request->user();
        abort_unless($user?->hasPermission('media-create_folder'), 403);

        $validated = $request->validate([
            'name' => 'nullable|string|max:255',
            'parent_id' => 'nullable|exists:media_folders,id',
        ]);

        $parentId = $request->filled('parent_id') ? $request->integer('parent_id') : null;
        if ($parentId) {
            $parent = MediaFolder::query()->findOrFail($parentId);
            abort_unless($this->mediaAccess->canAccessFolder($parent, $user), 403);
        }

        $name = $this->uniqueFolderName(
            $validated['name'] ?? 'New Folder',
            $parentId,
            ownerUserId: $user->id,
        );

        $folder = MediaFolder::create([
            'name' => $name,
            'parent_id' => $parentId,
            'owner_user_id' => $user->id,
        ]);
        $this->logMediaActivity('folder_created', $folder, ['name' => $folder->name]);

        return response()->json(['folder' => $folder], 201);
    }

    public function folderTree(Request $request)
    {
        $user = $request->user();
        abort_unless(
            $user && ($this->mediaAccess->canViewAll($user) || $this->mediaAccess->canViewOwn($user)),
            403,
        );
        $fileType = $request->get('file_type', 'all');

        $folders = $this->mediaAccess
            ->applyFolderScope(MediaFolder::query(), $user)
            ->select(['id', 'name', 'parent_id', 'owner_user_id'])
            ->withCount([
                'media' => fn ($query) => $this->applyMediaTypeFilter(
                    $this->mediaAccess->applyLibraryScope($query, $user),
                    $fileType,
                ),
                'children' => fn ($query) => $this->mediaAccess->applyFolderScope($query, $user),
            ])
            ->orderBy('name')
            ->get();

        return response()->json([
            'folders' => $this->buildFolderTree($folders),
        ]);
    }

    public function updateFolder(Request $request, MediaFolder $folder)
    {
        $user = $request->user();
        abort_unless(
            $user
                && $user->hasPermission('media-edit_folder')
                && $this->mediaAccess->canAccessFolder($folder, $user),
            403,
        );

        $validated = $request->validate([
            'name' => 'required|string|max:255',
        ]);

        $folder->update([
            'name' => $this->uniqueFolderName(
                $validated['name'],
                $folder->parent_id,
                $folder->id,
                $folder->owner_user_id,
            ),
        ]);
        $this->logMediaActivity('folder_renamed', $folder, ['name' => $folder->name]);

        return response()->json(['folder' => $folder->fresh()]);
    }

    public function destroyFolder(Request $request, MediaFolder $folder)
    {
        $user = $request->user();
        abort_unless(
            $user
                && $user->hasPermission('media-delete_folder')
                && $this->mediaAccess->canAccessFolder($folder, $user),
            403,
        );

        if ($folder->children()->exists() || $folder->media()->exists()) {
            return response()->json([
                'message' => 'Folder is not empty. Delete files and nested folders first.',
            ], 422);
        }

        $folder->delete();
        $this->logMediaActivity('folder_deleted', $folder, ['name' => $folder->name]);

        return response()->json(['message' => 'Folder deleted']);
    }

    public function move(Request $request)
    {
        $user = $request->user();
        abort_unless($user?->hasPermission('media-move'), 403);

        $validated = $request->validate([
            'image_ids' => 'nullable|array',
            'image_ids.*' => 'integer|exists:media,id',
            'folder_ids' => 'nullable|array',
            'folder_ids.*' => 'integer|exists:media_folders,id',
            'target_folder_id' => 'nullable|exists:media_folders,id',
        ]);

        $imageIds = collect($validated['image_ids'] ?? [])->unique()->values();
        $folderIds = collect($validated['folder_ids'] ?? [])->unique()->values();
        $targetFolderId = $request->filled('target_folder_id') ? $request->integer('target_folder_id') : null;

        if ($targetFolderId) {
            $targetFolder = MediaFolder::query()->findOrFail($targetFolderId);
            abort_unless($this->mediaAccess->canAccessFolder($targetFolder, $user), 403);
        }

        $accessibleMediaCount = $this->mediaAccess
            ->applyLibraryScope(Media::query(), $user)
            ->whereIn('id', $imageIds)
            ->count();
        $accessibleFolderCount = $this->mediaAccess
            ->applyFolderScope(MediaFolder::query(), $user)
            ->whereIn('id', $folderIds)
            ->count();

        abort_unless(
            $accessibleMediaCount === $imageIds->count()
                && $accessibleFolderCount === $folderIds->count(),
            403,
        );

        if ($imageIds->isEmpty() && $folderIds->isEmpty()) {
            return response()->json(['message' => 'Select at least one item to move.'], 422);
        }

        if ($targetFolderId && $folderIds->contains($targetFolderId)) {
            return response()->json(['message' => 'A folder cannot be moved inside itself.'], 422);
        }

        foreach ($folderIds as $folderId) {
            if ($targetFolderId && $this->folderIsDescendantOf($targetFolderId, $folderId)) {
                return response()->json(['message' => 'A folder cannot be moved inside one of its nested folders.'], 422);
            }
        }

        if ($imageIds->isNotEmpty()) {
            Media::query()
                ->whereIn('id', $imageIds)
                ->update(['folder_id' => $targetFolderId]);
        }

        if ($folderIds->isNotEmpty()) {
            MediaFolder::query()
                ->whereIn('id', $folderIds)
                ->update(['parent_id' => $targetFolderId]);
        }
        $this->logMediaActivity('moved', null, [
            'image_ids' => $imageIds,
            'folder_ids' => $folderIds,
            'target_folder_id' => $targetFolderId,
        ]);

        return response()->json(['message' => 'Selected items moved.']);
    }

    public function moveToStorage(Request $request)
    {
        $user = $request->user();
        abort_unless($user?->hasPermission('media-move'), 403);

        $validated = $request->validate([
            'media_ids' => 'nullable|array|max:500',
            'media_ids.*' => 'integer|distinct|exists:media,id',
            'folder_ids' => 'nullable|array|max:100',
            'folder_ids.*' => 'integer|distinct|exists:media_folders,id',
            'target_profile_id' => 'required|integer|exists:media_storage_profiles,id',
        ]);
        $mediaIds = collect($validated['media_ids'] ?? [])->map(fn ($id) => (int) $id)->values();
        $folderIds = collect($validated['folder_ids'] ?? [])->map(fn ($id) => (int) $id)->values();

        if ($mediaIds->isEmpty() && $folderIds->isEmpty()) {
            return response()->json(['message' => 'Select at least one file or folder.'], 422);
        }

        $query = $this->mediaAccess->applyLibraryScope(Media::query(), $user)
            ->whereIn('id', $mediaIds);
        $targetProfile = MediaStorageProfile::query()
            ->whereKey($validated['target_profile_id'])
            ->where('purpose', MediaStorageProfile::PURPOSE_PUBLIC)
            ->where('is_active', true)
            ->where('is_read_only', false)
            ->first();

        if (! $targetProfile) {
            return response()->json([
                'message' => 'The selected storage is not available for media migration.',
            ], 422);
        }
        $media = $query->get(['id', 'storage_profile_id']);
        $accessibleFolderCount = $this->mediaAccess
            ->applyFolderScope(MediaFolder::query(), $user)
            ->whereIn('id', $folderIds)
            ->count();

        abort_unless(
            $media->count() === $mediaIds->count()
                && $accessibleFolderCount === $folderIds->count(),
            403,
        );

        $pendingIds = $media
            ->where('storage_profile_id', '!=', $targetProfile->id)
            ->pluck('id')
            ->values();

        if ($pendingIds->isNotEmpty() || $folderIds->isNotEmpty()) {
            MoveMediaSelectionToStorageProfileJob::dispatch(
                $pendingIds->all(),
                $folderIds->all(),
                $targetProfile->id,
                $user->id,
                $this->mediaAccess->canViewAll($user),
            );
        }

        return response()->json([
            'message' => $pendingIds->isEmpty() && $folderIds->isEmpty()
                ? 'Selected files already use the target storage.'
                : 'Selected files and folders were queued to move to the target storage.',
            'queued_files' => $pendingIds->count(),
            'queued_folders' => $folderIds->count(),
            'skipped' => $media->count() - $pendingIds->count(),
            'target' => $targetProfile->name,
        ], $pendingIds->isEmpty() && $folderIds->isEmpty() ? 200 : 202);
    }

    public function stats(Request $request)
    {
        $user = $request->user();
        abort_unless(
            $user && ($this->mediaAccess->canViewAll($user) || $this->mediaAccess->canViewOwn($user)),
            403,
        );

        return response()->json($this->mediaStats($user));
    }

    public function activity(Request $request)
    {
        $user = $request->user();
        abort_unless(
            $user && ($this->mediaAccess->canViewAll($user) || $this->mediaAccess->canViewOwn($user)),
            403,
        );

        return response()->json([
            'activities' => MediaActivityLog::query()
                ->when(
                    ! $this->mediaAccess->canViewAll($user),
                    fn ($query) => $query->where('user_id', $user->id),
                )
                ->latest()
                ->limit(20)
                ->get(),
        ]);
    }

    public function toggleFavorite(Request $request, Media $media)
    {
        $user = $request->user();
        abort_unless($user && $this->mediaAccess->canAccess($media, $user), 403);

        $media->update(['is_favorite' => ! $media->is_favorite]);
        $this->logMediaActivity($media->is_favorite ? 'favorited' : 'unfavorited', $media, [
            'name' => $media->original_name,
        ]);

        return response()->json(['image' => $media->fresh()]);
    }

    public function restore(Request $request, $id)
    {
        $media = Media::onlyTrashed()->findOrFail($id);
        $user = $request->user();
        abort_unless(
            $user
                && $user->hasPermission('media-restore')
                && $this->mediaAccess->canAccess($media, $user),
            403,
        );
        $media->restore();
        $this->logMediaActivity('restored', $media, ['name' => $media->original_name]);

        return response()->json(['image' => $media->fresh()]);
    }

    public function forceDestroy(Request $request, $id)
    {
        $media = Media::withTrashed()->findOrFail($id);
        $user = $request->user();
        abort_unless(
            $user
                && $user->hasPermission('media-force_delete')
                && $this->mediaAccess->canAccess($media, $user),
            403,
        );

        try {
            $this->mediaService->deleteFiles($media);
        } catch (\Throwable $e) {
            return response()->json([
                'message' => 'Failed to delete file from storage.',
            ], 500);
        }

        $this->logMediaActivity('permanently_deleted', $media, ['name' => $media->original_name]);
        $media->forceDelete();

        return response()->json(['message' => 'Permanently deleted']);
    }

    public function destroyUploadedAsset(Request $request)
    {
        $validated = $request->validate([
            'media_id' => 'nullable|integer|exists:media,id|required_without:path',
            'path' => 'nullable|string|required_without:media_id',
        ]);

        $media = Media::query()
            ->when(
                isset($validated['media_id']),
                fn ($query) => $query->whereKey($validated['media_id']),
                fn ($query) => $query->where('path', ltrim(str_replace('\\', '/', $validated['path']), '/')),
            )
            ->firstOrFail();
        $user = $request->user();
        abort_unless($user && $this->mediaAccess->canAccess($media, $user), 403);

        $this->mediaService->deleteFiles($media);
        $media->forceDelete();

        return response()->json([
            'message' => 'File deleted successfully.',
            'media_id' => $media->id,
        ]);
    }

    public function uploadVideo(Request $request)
    {
        $file = $this->validatedManagedUpload($request, ['mp4', 'webm', 'ogg', 'mov', 'm4v', 'avi', 'mkv'], 'Invalid file type');
        $user = $request->user();
        abort_unless($user?->hasPermission('media-upload'), 403);
        $media = $this->mediaService->upload($file, [
            'uploaded_by' => $user->id,
            'owner_user_id' => $user->id,
            'directory' => self::MANAGED_VIDEO_DIR,
            'visibility' => 'public',
            'library_visible' => false,
        ]);

        return response()->json([
            ...$this->mediaPayload($media),
            'type' => strtolower(pathinfo($media->path, PATHINFO_EXTENSION)),
        ]);
    }

    /** FileManagerFolder
     *Only Folder Stores file to public/upload/images and returns JSON with url, metadata
     */
    public function uploadImageFolder(Request $request)
    {
        $file = $this->validatedManagedUpload(
            $request,
            ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'],
            'Invalid file type. Allowed: jpg, jpeg, png, gif, webp, svg'
        );
        $user = $request->user();
        abort_unless($user?->hasPermission('media-upload'), 403);
        $media = $this->mediaService->upload($file, [
            'uploaded_by' => $user->id,
            'owner_user_id' => $user->id,
            'directory' => self::MANAGED_IMAGE_DIR,
            'visibility' => 'public',
            'library_visible' => false,
        ]);

        return response()->json([
            ...$this->mediaPayload($media),
            'size' => $media->size_bytes,
            'size_formatted' => $media->size,
            'width' => $media->width,
            'height' => $media->height,
            'type' => strtolower(pathinfo($media->path, PATHINFO_EXTENSION)),
            'uploaded_at' => $media->created_at?->toIso8601String(),
        ]);
    }

    /** FileManagerFolder
     *Only Folder Get uploaded images pagination Supports ?page=1&perPage=12 for infinite scroll
     */
    public function getImages(Request $request)
    {
        $perPage = min(50, max(1, (int) $request->query('perPage', 12)));
        $user = $request->user();
        abort_unless($user && ($this->mediaAccess->canViewAll($user) || $this->mediaAccess->canViewOwn($user)), 403);
        $mediaPage = $this->mediaAccess
            ->applyOwnedScope(Media::query(), $user)
            ->where('path', 'like', self::MANAGED_IMAGE_DIR.'/%')
            ->latest()
            ->paginate($perPage);
        $images = $mediaPage->getCollection()
            ->map(fn (Media $media) => [
                ...$this->mediaPayload($media),
                'size' => $media->size_bytes,
                'size_formatted' => $media->size,
                'width' => $media->width,
                'height' => $media->height,
                'type' => strtolower(pathinfo($media->path, PATHINFO_EXTENSION)),
                'uploaded_at' => $media->created_at?->toIso8601String(),
            ])
            ->values();

        return response()->json([
            'images' => $images,
            'total' => $mediaPage->total(),
            'page' => $mediaPage->currentPage(),
            'perPage' => $perPage,
            'hasMore' => $mediaPage->hasMorePages(),
        ]);
    }

    // Size Format
    private function formatBytes($bytes, $precision = 2)
    {
        $units = ['B', 'KB', 'MB', 'GB'];
        for ($i = 0; $bytes > 1024 && $i < count($units) - 1; $i++) {
            $bytes /= 1024;
        }

        return round($bytes, $precision).' '.$units[$i];
    }

    private function allowedUploadExtensions(array $upload, string $fileType): array
    {
        $settingsKey = match ($fileType) {
            'image', 'svg' => 'allowed_image_types',
            'video' => 'allowed_video_types',
            'audio' => 'allowed_audio_types',
            'document' => 'allowed_document_types',
            'archive' => 'allowed_archive_types',
            default => null,
        };

        if ($fileType === 'all' || ! $settingsKey) {
            return [];
        }

        $extensions = collect($upload[$settingsKey] ?? [])
            ->map(fn ($extension) => strtolower(trim((string) $extension, " .\t\n\r\0\x0B")))
            ->filter()
            ->values()
            ->all();

        if ($fileType === 'svg') {
            $svgAllowed = array_values(array_filter($extensions, fn ($extension) => $extension === 'svg'));

            return $extensions ? $svgAllowed : ['svg'];
        }

        return $extensions;
    }

    private function validateMediaUpload($file, string $requestedFileType, array $upload): void
    {
        $extension = strtolower($file->getClientOriginalExtension() ?: '');
        $detectedFileType = $this->detectUploadFileType($file);
        $allowedExtensions = $this->allowedUploadExtensions($upload, $detectedFileType);
        $maxUploadSize = $this->maxUploadSizeForType($upload, $detectedFileType);

        if ($requestedFileType !== 'all' && ! $this->uploadedFileMatchesType($file, $requestedFileType)) {
            throw ValidationException::withMessages([
                'files' => ['Please upload '.$this->uploadTypeLabel($requestedFileType).' only.'],
            ]);
        }

        if ($file->getSize() > $maxUploadSize * 1024 * 1024) {
            throw ValidationException::withMessages([
                'files' => [$file->getClientOriginalName().": File exceeds max size of {$maxUploadSize} MB."],
            ]);
        }

        if ($allowedExtensions !== [] && ! in_array($extension, $allowedExtensions, true)) {
            throw ValidationException::withMessages([
                'files' => [
                    $file->getClientOriginalName().': Invalid '.$this->uploadTypeLabel($detectedFileType)
                    .' format. Allowed: '.implode(', ', $allowedExtensions),
                ],
            ]);
        }
    }

    private function maxUploadSizeForType(array $upload, string $fileType): int
    {
        $settingsKey = match ($fileType) {
            'image', 'svg' => 'max_image_size',
            'video' => 'max_video_size',
            'audio' => 'max_audio_size',
            'document' => 'max_document_size',
            'archive' => 'max_archive_size',
            default => null,
        };

        $globalMaxSize = (int) ($upload['max_upload_size'] ?? 25);
        $typeMaxSize = $settingsKey ? (int) ($upload[$settingsKey] ?? 0) : 0;

        return $typeMaxSize > 0 ? $typeMaxSize : max(1, $globalMaxSize);
    }

    private function detectUploadFileType($file): string
    {
        $mimeType = strtolower((string) $file->getClientMimeType());
        $extension = strtolower($file->getClientOriginalExtension() ?: '');
        $archiveExtensions = ['zip', 'rar', '7z', 'tar', 'gz', 'bz2'];
        $documentExtensions = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'txt', 'rtf'];

        if ($mimeType === 'image/svg+xml' || $extension === 'svg') {
            return 'svg';
        }

        if (str_starts_with($mimeType, 'image/')) {
            return 'image';
        }

        if (str_starts_with($mimeType, 'video/')) {
            return 'video';
        }

        if (str_starts_with($mimeType, 'audio/')) {
            return 'audio';
        }

        if (in_array($extension, $archiveExtensions, true) || str_contains($mimeType, 'zip') || str_contains($mimeType, 'compressed') || str_contains($mimeType, 'archive')) {
            return 'archive';
        }

        if (str_starts_with($mimeType, 'text/') || str_contains($mimeType, 'pdf') || str_contains($mimeType, 'document') || in_array($extension, $documentExtensions, true)) {
            return 'document';
        }

        return 'all';
    }

    private function uploadedFileMatchesType($file, string $fileType): bool
    {
        $mimeType = strtolower((string) $file->getClientMimeType());
        $extension = strtolower($file->getClientOriginalExtension() ?: '');
        $archiveExtensions = ['zip', 'rar', '7z', 'tar', 'gz', 'bz2'];
        $documentExtensions = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'txt', 'rtf'];

        return match ($fileType) {
            'all' => true,
            'image' => str_starts_with($mimeType, 'image/') || in_array($extension, ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'tiff'], true),
            'svg' => $mimeType === 'image/svg+xml' || $extension === 'svg',
            'video' => str_starts_with($mimeType, 'video/'),
            'audio' => str_starts_with($mimeType, 'audio/'),
            'archive' => in_array($extension, $archiveExtensions, true) || str_contains($mimeType, 'zip') || str_contains($mimeType, 'compressed') || str_contains($mimeType, 'archive'),
            'document' => ! in_array($extension, $archiveExtensions, true)
                && (str_starts_with($mimeType, 'text/') || str_contains($mimeType, 'pdf') || str_contains($mimeType, 'document') || in_array($extension, $documentExtensions, true)),
            default => true,
        };
    }

    private function uploadTypeLabel(string $fileType): string
    {
        return match ($fileType) {
            'image' => 'images',
            'svg' => 'SVG files',
            'video' => 'videos',
            'audio' => 'audio files',
            'document' => 'documents',
            'archive' => 'archives',
            default => 'supported files',
        };
    }

    private function mediaPayload(Media $media): array
    {
        return [
            'media_id' => $media->id,
            'url' => $media->url,
            'path' => $media->path,
            'disk' => $media->disk,
            'storage_profile_id' => $media->storage_profile_id,
            'filename' => basename($media->path),
        ];
    }

    private function validatedManagedUpload(Request $request, array $allowedExtensions, string $invalidMessage)
    {
        if (! $request->hasFile('file')) {
            throw new HttpResponseException(response()->json(['message' => 'No file uploaded'], 400));
        }

        $file = $request->file('file');
        if (! $file->isValid()) {
            throw new HttpResponseException(response()->json(['message' => 'Uploaded file is not valid'], 400));
        }

        $extension = strtolower($file->getClientOriginalExtension() ?: '');
        if (! in_array($extension, $allowedExtensions, true)) {
            throw new HttpResponseException(response()->json(['message' => $invalidMessage], 400));
        }

        return $file;
    }

    private function mediaListColumns(): array
    {
        return [
            'id',
            'folder_id',
            'storage_profile_id',
            'disk',
            'filename',
            'original_name',
            'title',
            'path',
            'thumbnail_path',
            'mime_type',
            'size',
            'size_bytes',
            'checksum',
            'width',
            'height',
            'alt_text',
            'caption',
            'description',
            'is_favorite',
            'uploaded_by',
            'owner_user_id',
            'visibility',
            'library_visible',
            'created_at',
            'updated_at',
            'deleted_at',
        ];
    }

    private function applyMediaTypeFilter($query, string $fileType)
    {
        if ($fileType === 'all') {
            return $query;
        }

        return match ($fileType) {
            'image' => $query->where('mime_type', 'like', 'image/%'),
            'svg' => $query->where(function ($query) {
                $query->where('mime_type', 'image/svg+xml')
                    ->orWhere('original_name', 'like', '%.svg')
                    ->orWhere('path', 'like', '%.svg');
            }),
            'video' => $query->where('mime_type', 'like', 'video/%'),
            'audio' => $query->where('mime_type', 'like', 'audio/%'),
            'archive' => $query->where(function ($query) {
                $query->where('mime_type', 'like', '%zip%')
                    ->orWhere('mime_type', 'like', '%compressed%')
                    ->orWhere('mime_type', 'like', '%archive%');
            }),
            'document' => $query->where(function ($query) {
                $query->where(function ($query) {
                    $query->where('mime_type', 'like', 'text/%')
                        ->orWhere('mime_type', 'like', '%pdf%')
                        ->orWhere('mime_type', 'like', '%document%')
                        ->orWhere('mime_type', 'like', '%word%')
                        ->orWhere('mime_type', 'like', '%excel%')
                        ->orWhere('mime_type', 'like', '%spreadsheet%')
                        ->orWhere('mime_type', 'like', '%powerpoint%')
                        ->orWhere('mime_type', 'like', '%presentation%');
                })
                    ->where('mime_type', 'not like', '%zip%')
                    ->where('mime_type', 'not like', '%compressed%')
                    ->where('mime_type', 'not like', '%archive%');
            }),
            default => $query,
        };
    }

    private function uniqueFolderName(
        string $name,
        ?int $parentId = null,
        ?int $ignoreId = null,
        ?int $ownerUserId = null,
    ): string {
        $baseName = trim($name) ?: 'New Folder';
        $candidate = $baseName;
        $counter = 2;

        while (
            MediaFolder::query()
                ->where('parent_id', $parentId)
                ->where('owner_user_id', $ownerUserId)
                ->when($ignoreId, fn ($query) => $query->where('id', '!=', $ignoreId))
                ->where('name', $candidate)
                ->exists()
        ) {
            $candidate = "{$baseName} ({$counter})";
            $counter++;
        }

        return $candidate;
    }

    private function uploadFolderId(Request $request): ?int
    {
        $user = $request->user();

        if ($request->filled('folder_id')) {
            return $request->integer('folder_id');
        }

        $folderPath = collect(preg_split('#[\\\\/]+#', (string) $request->input('folder_name', '')))
            ->map(fn ($name) => trim($name))
            ->filter()
            ->values();

        if ($folderPath->isEmpty()) {
            return null;
        }

        try {
            return DB::transaction(function () use ($folderPath, $user) {
                $parentId = null;

                foreach ($folderPath as $folderName) {
                    MediaFolder::query()
                        ->where('parent_id', $parentId)
                        ->where('owner_user_id', $user->id)
                        ->lockForUpdate()
                        ->get(['id']);

                    $folder = $this->folderByName($folderName, $parentId, $user->id);

                    if (! $folder) {
                        $folder = MediaFolder::create([
                            'name' => $folderName,
                            'parent_id' => $parentId,
                            'owner_user_id' => $user->id,
                        ]);
                    }

                    $parentId = $folder->id;
                }

                return $parentId;
            });
        } catch (QueryException $exception) {
            if ($exception->getCode() !== '23000') {
                throw $exception;
            }

            $folder = $this->folderPath($folderPath->all(), $user->id);

            if (! $folder) {
                throw $exception;
            }

            return $folder->id;
        }
    }

    private function folderPath(array $folderPath, int $ownerUserId): ?MediaFolder
    {
        $parentId = null;
        $folder = null;

        foreach ($folderPath as $folderName) {
            $folder = $this->folderByName($folderName, $parentId, $ownerUserId);

            if (! $folder) {
                return null;
            }

            $parentId = $folder->id;
        }

        return $folder;
    }

    private function folderByName(
        string $folderName,
        ?int $parentId = null,
        ?int $ownerUserId = null,
    ): ?MediaFolder {
        return MediaFolder::query()
            ->where('parent_id', $parentId)
            ->where('owner_user_id', $ownerUserId)
            ->where('name', $folderName)
            ->orderBy('id')
            ->first();
    }

    private function normalizeMediaDisplayTitle(?string $title, Media $media): ?string
    {
        $title = trim((string) $title);

        if ($title === '') {
            return null;
        }

        $extension = strtolower(pathinfo($media->original_name ?: $media->path, PATHINFO_EXTENSION));

        if ($extension === '') {
            return $title;
        }

        $titleExtension = strtolower(pathinfo($title, PATHINFO_EXTENSION));

        if ($titleExtension !== '') {
            return $title;
        }

        $maxBaseLength = max(1, 255 - strlen($extension) - 1);
        $baseTitle = Str::limit($title, $maxBaseLength, '');

        return "{$baseTitle}.{$extension}";
    }

    private function breadcrumbs(?int $folderId): array
    {
        if (! $folderId) {
            return [];
        }

        $breadcrumbs = [];
        $folder = MediaFolder::find($folderId);

        while ($folder) {
            array_unshift($breadcrumbs, [
                'id' => $folder->id,
                'name' => $folder->name,
            ]);

            $folder = $folder->parent;
        }

        return $breadcrumbs;
    }

    private function buildFolderTree($folders, ?int $parentId = null): array
    {
        $childrenByParent = $folders->groupBy(fn ($folder) => $folder->parent_id ?? 'root');

        return $this->buildFolderTreeFromGroups($childrenByParent, $parentId);
    }

    private function buildFolderTreeFromGroups($childrenByParent, ?int $parentId = null): array
    {
        return $childrenByParent
            ->get($parentId ?? 'root', collect())
            ->values()
            ->map(function ($folder) use ($childrenByParent) {
                $children = $this->buildFolderTreeFromGroups($childrenByParent, $folder->id);
                $directFileCount = (int) ($folder->media_count ?? 0);
                $nestedFileCount = collect($children)->sum('total_files_count');

                return [
                    'id' => $folder->id,
                    'name' => $folder->name,
                    'parent_id' => $folder->parent_id,
                    'file_count' => $directFileCount,
                    'child_folder_count' => (int) ($folder->children_count ?? count($children)),
                    'total_files_count' => $directFileCount + $nestedFileCount,
                    'children' => $children,
                ];
            })
            ->toArray();
    }

    private function attachFolderCounts($folders, $allFolders)
    {
        $directCounts = $allFolders->pluck('media_count', 'id');
        $childrenByParent = $allFolders->groupBy(fn ($folder) => $folder->parent_id ?? 'root');
        $memo = [];

        return $folders->map(function ($folder) use ($childrenByParent, $directCounts, &$memo) {
            $directFileCount = (int) ($folder->media_count ?? 0);

            $folder->setAttribute('file_count', $directFileCount);
            $folder->setAttribute('child_folder_count', (int) ($folder->children_count ?? 0));
            $folder->setAttribute('total_files_count', $this->nestedFileCount($folder->id, $childrenByParent, $directCounts, $memo));

            return $folder;
        });
    }

    private function nestedFileCount(int $folderId, $childrenByParent, $directCounts, array &$memo): int
    {
        if (array_key_exists($folderId, $memo)) {
            return $memo[$folderId];
        }

        $total = (int) ($directCounts[$folderId] ?? 0);

        foreach ($childrenByParent->get($folderId, collect()) as $child) {
            $total += $this->nestedFileCount($child->id, $childrenByParent, $directCounts, $memo);
        }

        $memo[$folderId] = $total;

        return $memo[$folderId];
    }

    private function mediaStats(User $user): array
    {
        $activeQuery = $this->mediaAccess->applyLibraryScope(Media::query(), $user);
        $totals = (clone $activeQuery)
            ->selectRaw('COUNT(*) AS total_files')
            ->selectRaw('COALESCE(SUM(size_bytes), 0) AS total_size_bytes')
            ->selectRaw('COALESCE(SUM(CASE WHEN is_favorite = 1 THEN 1 ELSE 0 END), 0) AS favorite_files')
            ->first();
        $duplicateChecksums = $this->mediaAccess
            ->applyLibraryScope(Media::query(), $user)
            ->select('checksum')
            ->whereNotNull('checksum')
            ->groupBy('checksum')
            ->havingRaw('COUNT(*) > 1');
        $totalSizeBytes = (int) ($totals?->total_size_bytes ?? 0);

        return [
            'total_files' => (int) ($totals?->total_files ?? 0),
            'total_folders' => $this->mediaAccess
                ->applyFolderScope(MediaFolder::query(), $user)
                ->count(),
            'total_size_bytes' => $totalSizeBytes,
            'total_size' => $this->formatBytes($totalSizeBytes),
            'favorite_files' => (int) ($totals?->favorite_files ?? 0),
            'trash_files' => $this->mediaAccess
                ->applyLibraryScope(Media::onlyTrashed(), $user)
                ->count(),
            'duplicate_files' => $this->mediaAccess
                ->applyLibraryScope(Media::query(), $user)
                ->whereIn('checksum', $duplicateChecksums)
                ->count(),
            'largest_files' => $this->mediaAccess
                ->applyLibraryScope(Media::query(), $user)
                ->orderByDesc('size_bytes')
                ->limit(5)
                ->get(['id', 'original_name', 'size', 'size_bytes', 'mime_type']),
        ];
    }

    private function duplicateCount(Media $media): int
    {
        if (! $media->checksum) {
            return 0;
        }

        return Media::query()
            ->where('checksum', $media->checksum)
            ->count();
    }

    private function logMediaActivity(string $action, $subject = null, array $properties = []): void
    {
        MediaActivityLog::create([
            'action' => $action,
            'subject_type' => $subject ? get_class($subject) : null,
            'subject_id' => $subject?->id,
            'user_id' => auth()->id(),
            'properties' => $properties,
        ]);
    }

    private function folderIsDescendantOf(int $folderId, int $ancestorId): bool
    {
        $folder = MediaFolder::find($folderId);

        while ($folder) {
            if ((int) $folder->parent_id === $ancestorId) {
                return true;
            }

            $folder = $folder->parent;
        }

        return false;
    }

    private function migrationTargetProfiles()
    {
        return MediaStorageProfile::query()
            ->where('purpose', MediaStorageProfile::PURPOSE_PUBLIC)
            ->where('is_active', true)
            ->where('is_read_only', false)
            ->whereIn('slug', [
                MediaStorageProfile::PUBLIC_LOCAL_SLUG,
                MediaStorageProfile::PUBLIC_S3_SLUG,
            ])
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->get(['id', 'name', 'driver', 'provider', 'is_default']);
    }

    private function fullTextSearchQuery(string $search): ?string
    {
        $terms = collect(preg_split('/\s+/u', trim($search)) ?: [])
            ->map(fn (string $term) => preg_replace('/[^\pL\pN_-]+/u', '', $term))
            ->filter(fn (?string $term) => $term && mb_strlen($term) >= 3)
            ->take(8)
            ->map(fn (string $term) => '+'.$term.'*')
            ->values();

        return $terms->isEmpty() ? null : $terms->implode(' ');
    }
}
