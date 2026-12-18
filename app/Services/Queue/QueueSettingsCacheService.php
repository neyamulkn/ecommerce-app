<?php

namespace App\Services\Queue;

use App\Models\QueueFeatureSetting;
use App\Models\QueueGlobalSetting;
use Illuminate\Support\Facades\Cache;

class QueueSettingsCacheService
{
    public const CACHE_KEY = 'queue_manager.settings';

    public function remember(): array
    {
        return Cache::remember(self::CACHE_KEY, 1800, function (): array {
            return [
                'global' => QueueGlobalSetting::current()->toArray(),
                'features' => QueueFeatureSetting::query()
                    ->get()
                    ->keyBy('feature_key')
                    ->map(fn (QueueFeatureSetting $setting) => $setting->toArray())
                    ->all(),
            ];
        });
    }

    public function clear(): void
    {
        Cache::forget(self::CACHE_KEY);
    }
}
