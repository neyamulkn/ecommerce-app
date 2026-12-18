<?php

namespace App\Services;

use App\Models\Media;
use App\Models\MediaFolder;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

class MediaAccessService
{
    public function canViewAll(User $user): bool
    {
        return $user->hasPermission('media-view_all');
    }

    public function canViewOwn(User $user): bool
    {
        return $user->hasPermission('media-view_own');
    }

    public function applyLibraryScope(Builder $query, User $user): Builder
    {
        $query->where('library_visible', true);

        return $this->applyOwnedScope($query, $user);
    }

    public function applyOwnedScope(Builder $query, User $user): Builder
    {

        if ($this->canViewAll($user)) {
            return $query;
        }

        if (! $this->canViewOwn($user)) {
            return $query->whereRaw('1 = 0');
        }

        return $query->where(function (Builder $query) use ($user) {
            $query->where('uploaded_by', $user->id)
                ->orWhere('owner_user_id', $user->id);
        });
    }

    public function applyFolderScope(Builder $query, User $user): Builder
    {
        if ($this->canViewAll($user)) {
            return $query;
        }

        if (! $this->canViewOwn($user)) {
            return $query->whereRaw('1 = 0');
        }

        return $query->where('owner_user_id', $user->id);
    }

    public function canAccess(Media $media, User $user): bool
    {
        return $this->canViewAll($user)
            || (int) $media->uploaded_by === (int) $user->id
            || (int) $media->owner_user_id === (int) $user->id;
    }

    public function canAccessFolder(MediaFolder $folder, User $user): bool
    {
        return $this->canViewAll($user)
            || (int) $folder->owner_user_id === (int) $user->id;
    }
}
