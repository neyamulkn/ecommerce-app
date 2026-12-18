<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\MediaStorageProfile;
use App\Models\SiteSetting;
use App\Services\PublicStorageLinkService;
use App\Services\SiteSettingService;
use App\Support\MediaStorage;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

class MediaSettingsController extends Controller
{
    public function index()
    {
        $setting = SiteSetting::where('key', 'media_settings')->first();

        if (! $setting) {
            return response()->json($this->getDefaultSettings());
        }

        return response()->json(array_replace_recursive(
            $this->getDefaultSettings(),
            is_array($setting->value) ? $setting->value : []
        ));
    }

    public function update(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'disk' => 'required|in:public,s3',
            'storage.public.url' => 'nullable|string|max:255',
            'storage.public.root' => 'nullable|string|max:255',
            'storage.public.visibility' => 'nullable|in:public,private',
            'storage.local.root' => 'nullable|string|max:255',
            'storage.local.url' => 'nullable|string|max:255',
            'storage.s3.provider' => 'nullable|in:aws,wasabi,cloudflare_r2,digitalocean_spaces,backblaze_b2,minio,custom',
            'storage.s3.key' => 'nullable|string|max:255',
            'storage.s3.secret' => 'nullable|string|max:255',
            'storage.s3.region' => 'nullable|string|max:255',
            'storage.s3.bucket' => 'nullable|string|max:255',
            'storage.s3.url' => 'nullable|string|max:255',
            'storage.s3.endpoint' => 'nullable|string|max:255',
            'storage.s3.use_path_style_endpoint' => 'boolean',
            'optimization.enabled' => 'boolean',
            'optimization.convert_to_webp' => 'boolean',
            'optimization.quality' => 'integer|min:1|max:100',
            'optimization.resize_large' => 'boolean',
            'optimization.generate_thumbnail' => 'boolean',
            'resize.enabled' => 'boolean',
            'resize.sizes.large' => 'integer|min:1',
            'resize.sizes.medium' => 'integer|min:1',
            'resize.sizes.small' => 'integer|min:1',
            'resize.sizes.thumbnail' => 'integer|min:1',
            'resize.thumb_height' => 'integer|min:1',
            'resize.keep_aspect_ratio' => 'boolean',
            'resize.prevent_upsize' => 'boolean',
            'upload.max_upload_size' => 'integer|min:1',
            'upload.max_image_size' => 'nullable|integer|min:1',
            'upload.max_video_size' => 'nullable|integer|min:1',
            'upload.max_audio_size' => 'nullable|integer|min:1',
            'upload.max_document_size' => 'nullable|integer|min:1',
            'upload.max_archive_size' => 'nullable|integer|min:1',
            'upload.allowed_image_types' => 'nullable|array',
            'upload.allowed_image_types.*' => 'string',
            'upload.allowed_video_types' => 'nullable|array',
            'upload.allowed_video_types.*' => 'string',
            'upload.allowed_audio_types' => 'nullable|array',
            'upload.allowed_audio_types.*' => 'string',
            'upload.allowed_document_types' => 'nullable|array',
            'upload.allowed_document_types.*' => 'string',
            'upload.allowed_archive_types' => 'nullable|array',
            'upload.allowed_archive_types.*' => 'string',
            'watermark.enabled' => 'boolean',
            'watermark.image' => 'nullable|string',
            'watermark.position' => 'string',
            'watermark.opacity' => 'integer|min:0|max:100',
            'watermark.size_percentage' => 'integer|min:1|max:100',
            'folder_structure' => 'required|in:flat,year,year_month,year_month_day',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        DB::transaction(function () use ($request): void {
            $settings = $request->all();
            SiteSettingService::updateOrCreate('media_settings', $settings);
            $this->syncDefaultPublicProfile($settings);
        });

        return response()->json(['message' => 'Media settings updated successfully']);
    }

    public function test(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'disk' => 'nullable|in:public,s3',
        ]);

        if ($validator->fails()) {
            return response()->json(['errors' => $validator->errors()], 422);
        }

        $disk = MediaStorage::diskName($request->string('disk')->toString() ?: null);
        $configurationErrors = MediaStorage::configurationErrors($disk);

        if ($configurationErrors !== []) {
            return response()->json([
                'message' => 'Storage configuration is incomplete.',
                'errors' => [
                    'disk' => $configurationErrors,
                ],
            ], 422);
        }

        try {
            $storage = MediaStorage::filesystem($disk);

            if ($disk === 's3') {
                $storage->files('', 1);
            } else {
                $storage->exists('');
            }

            return response()->json([
                'message' => 'Storage connection looks good.',
                'disk' => $disk,
            ]);
        } catch (\Throwable $exception) {
            report($exception);

            return response()->json([
                'message' => 'Storage connection test failed.',
                'disk' => $disk,
                'error' => app()->isProduction()
                    ? 'Unable to connect using the current settings.'
                    : $exception->getMessage(),
            ], 422);
        }
    }

    public function createStorageLink(PublicStorageLinkService $storageLinkService)
    {
        try {
            $message = $storageLinkService->createOrRebuild();

            return response()->json([
                'message' => $message,
            ]);
        } catch (\RuntimeException $exception) {
            return response()->json([
                'message' => $exception->getMessage(),
            ], 422);
        } catch (\Throwable $exception) {
            report($exception);

            return response()->json([
                'message' => app()->isProduction()
                    ? 'Unable to create the public storage link.'
                    : $exception->getMessage(),
            ], 500);
        }
    }

    private function getDefaultSettings()
    {
        return [
            'disk' => 'public',
            'storage' => [
                'public' => [
                    'root' => 'app/public',
                    'url' => '/storage',
                    'visibility' => 'public',
                ],
                'local' => [
                    'root' => 'app/private',
                    'url' => '',
                ],
                's3' => [
                    'provider' => 'aws',
                    'key' => '',
                    'secret' => '',
                    'region' => 'us-east-1',
                    'bucket' => '',
                    'url' => '',
                    'endpoint' => '',
                    'use_path_style_endpoint' => false,
                ],
            ],
            'optimization' => [
                'enabled' => true,
                'convert_to_webp' => true,
                'quality' => 75,
                'resize_large' => true,
                'generate_thumbnail' => true,
            ],
            'resize' => [
                'enabled' => true,
                'sizes' => [
                    'large' => 2000,
                    'medium' => 1000,
                    'small' => 500,
                    'thumbnail' => 300,
                ],
                'thumb_height' => 300,
                'keep_aspect_ratio' => true,
                'prevent_upsize' => true,
            ],
            'upload' => [
                'max_upload_size' => 25,
                'max_image_size' => null,
                'max_video_size' => null,
                'max_audio_size' => null,
                'max_document_size' => null,
                'max_archive_size' => null,
                'allowed_image_types' => [],
                'allowed_video_types' => [],
                'allowed_audio_types' => [],
                'allowed_document_types' => [],
                'allowed_archive_types' => [],
            ],
            'watermark' => [
                'enabled' => false,
                'image' => null,
                'position' => 'bottom-right',
                'opacity' => 50,
                'size_percentage' => 20,
            ],
            'folder_structure' => 'year_month',
        ];
    }

    private function syncDefaultPublicProfile(array $settings): void
    {
        $disk = $settings['disk'];
        $isS3 = $disk === 's3';
        $s3 = data_get($settings, 'storage.s3', []);
        $profileSlug = $isS3
            ? MediaStorageProfile::PUBLIC_S3_SLUG
            : MediaStorageProfile::PUBLIC_LOCAL_SLUG;

        MediaStorageProfile::query()
            ->where('purpose', MediaStorageProfile::PURPOSE_PUBLIC)
            ->lockForUpdate()
            ->get(['id']);

        MediaStorageProfile::query()
            ->where('purpose', MediaStorageProfile::PURPOSE_PUBLIC)
            ->update(['is_default' => false]);

        $profile = MediaStorageProfile::query()->updateOrCreate(
            ['slug' => $profileSlug],
            [
                'name' => $isS3
                    ? 'Public '.Str::headline((string) ($s3['provider'] ?? 'S3')).' ('.($s3['bucket'] ?? 'bucket').')'
                    : 'Public local storage',
                'driver' => $isS3 ? 's3' : 'public',
                'provider' => $isS3 ? ($s3['provider'] ?? 'aws') : null,
                'purpose' => MediaStorageProfile::PURPOSE_PUBLIC,
                'configuration' => $isS3 ? [
                    'key' => $s3['key'] ?? '',
                    'secret' => $s3['secret'] ?? '',
                    'region' => $s3['region'] ?? 'us-east-1',
                    'bucket' => $s3['bucket'] ?? '',
                    'endpoint' => $s3['endpoint'] ?? '',
                    'use_path_style_endpoint' => (bool) ($s3['use_path_style_endpoint'] ?? false),
                ] : null,
                'base_url' => $isS3 ? ($s3['url'] ?? null) : '/storage',
                'is_default' => true,
                'is_active' => true,
                'is_read_only' => false,
            ],
        );

        MediaStorageProfile::query()
            ->where('purpose', MediaStorageProfile::PURPOSE_PUBLIC)
            ->where('driver', $profile->driver)
            ->where('id', '!=', $profile->id)
            ->update([
                'is_default' => false,
                'is_active' => false,
                'is_read_only' => true,
            ]);

        MediaStorageProfile::query()
            ->where('purpose', MediaStorageProfile::PURPOSE_PUBLIC)
            ->where('driver', $profile->driver)
            ->where('id', '!=', $profile->id)
            ->whereDoesntHave('media')
            ->delete();
    }
}
