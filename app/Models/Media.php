<?php

namespace App\Models;

use App\Support\MediaStorage;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\URL;

class Media extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'folder_id',
        'storage_profile_id',
        'filename',
        'original_name',
        'title',
        'path',
        'thumbnail_path',
        'disk',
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
    ];

    protected $casts = [
        'is_favorite' => 'boolean',
        'library_visible' => 'boolean',
        'deleted_at' => 'datetime',
    ];

    protected $appends = ['url', 'thumb_url'];

    public function getUrlAttribute()
    {
        return $this->generateUrl($this->path);
    }

    public function getThumbUrlAttribute()
    {
        if (! $this->thumbnail_path) {
            return null;
        }

        return $this->generateUrl($this->thumbnail_path);
    }

    protected function generateUrl($path)
    {
        if ($this->visibility === 'private') {
            $profile = MediaStorage::profile((int) $this->storage_profile_id);

            if ($profile->driver === 's3') {
                return MediaStorage::filesystemForProfile($profile)->temporaryUrl($path, now()->addMinutes(10));
            }

            return URL::temporarySignedRoute(
                'media.private.show',
                now()->addMinutes(10),
                [
                    'media' => $this->getKey(),
                    'variant' => $path === $this->thumbnail_path ? 'thumbnail' : 'original',
                ],
            );
        }

        return MediaStorage::url($path, $this->disk, $this->storage_profile_id);
    }

    public function storageProfile(): BelongsTo
    {
        return $this->belongsTo(MediaStorageProfile::class, 'storage_profile_id');
    }

    public function folder()
    {
        return $this->belongsTo(MediaFolder::class);
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_user_id');
    }

    public function deleteFile()
    {
        MediaStorage::filesystemForProfile((int) $this->storage_profile_id)
            ->delete(array_filter([$this->path, $this->thumbnail_path]));
    }
}
