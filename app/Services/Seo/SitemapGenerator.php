<?php

namespace App\Services\Seo;

use App\Contracts\Seo\SitemapProvider;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

class SitemapGenerator
{
    public function indexXml(): string
    {
        return Cache::remember(
            $this->cacheKey('index'),
            (int) config('sitemap.cache_ttl', 3600),
            fn () => $this->renderIndexXml()
        );
    }

    public function childXml(string $providerKey, int $page): string
    {
        $provider = $this->provider($providerKey);

        abort_if(! $provider, 404);
        abort_if($page < 1 || $page > $this->chunkCount($provider), 404);

        return Cache::remember(
            $this->cacheKey($providerKey . '_' . $page),
            (int) config('sitemap.cache_ttl', 3600),
            fn () => $this->renderUrlsetXml($this->entries($provider, $page))
        );
    }

    public static function forgetCache(): void
    {
        $key = config('sitemap.cache_version_key', 'seo_sitemap_version');

        Cache::put($key, ((int) Cache::get($key, 1)) + 1);
    }

    private function entries(SitemapProvider $provider, int $page): Collection
    {
        return collect($provider->entries($page, $this->chunkSize()))
            ->filter(fn ($entry) => $entry instanceof SitemapEntry && filled($entry->loc))
            ->unique(fn (SitemapEntry $entry) => $entry->loc)
            ->values();
    }

    private function provider(string $providerKey): ?SitemapProvider
    {
        return collect($this->providers())
            ->first(fn (SitemapProvider $provider) => $provider->key() === $providerKey);
    }

    private function providers(): array
    {
        $packageConfig = app(PackageSitemapConfigLoader::class);

        $providers = collect($this->configuredProviders($packageConfig))
            ->all();

        return $providers;
    }

    private function configuredProviders(PackageSitemapConfigLoader $packageConfig): array
    {
        return collect(config('sitemap.configured_sources', []))
            ->merge($packageConfig->configuredSources())
            ->map(function (array $source, string $key) {
                return new ConfiguredSitemapProvider(Str::slug($key, '-'), $source);
            })
            ->filter(fn (ConfiguredSitemapProvider $provider) => $provider->total() > 0)
            ->all();
    }

    private function renderIndexXml(): string
    {
        $xml = ['<?xml version="1.0" encoding="UTF-8"?>'];
        $xml[] = '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';

        foreach ($this->providers() as $provider) {
            $chunks = $this->chunkCount($provider);

            for ($page = 1; $page <= $chunks; $page++) {
                $xml[] = '    <sitemap>';
                $xml[] = '        <loc>' . e(url("/sitemaps/sitemap-{$provider->key()}-{$page}.xml")) . '</loc>';
                $xml[] = '    </sitemap>';
            }
        }

        $xml[] = '</sitemapindex>';

        return implode("\n", $xml) . "\n";
    }

    private function renderUrlsetXml(Collection $entries): string
    {
        $xml = ['<?xml version="1.0" encoding="UTF-8"?>'];
        $xml[] = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';

        foreach ($entries as $entry) {
            $xml[] = '    <url>';
            $xml[] = '        <loc>' . e($entry->loc) . '</loc>';

            if ($entry->lastmod) {
                $xml[] = '        <lastmod>' . $entry->lastmod->format('Y-m-d') . '</lastmod>';
            }

            if ($entry->changefreq) {
                $xml[] = '        <changefreq>' . e($entry->changefreq) . '</changefreq>';
            }

            if ($entry->priority) {
                $xml[] = '        <priority>' . e($entry->priority) . '</priority>';
            }

            $xml[] = '    </url>';
        }

        $xml[] = '</urlset>';

        return implode("\n", $xml) . "\n";
    }

    private function chunkCount(SitemapProvider $provider): int
    {
        return (int) ceil($provider->total() / $this->chunkSize());
    }

    private function chunkSize(): int
    {
        return max(1, min(50000, (int) config('sitemap.chunk_size', 1000)));
    }

    private function cacheKey(string $name): string
    {
        $baseKey = config('sitemap.cache_key', 'seo_sitemap_xml');
        $version = Cache::get(config('sitemap.cache_version_key', 'seo_sitemap_version'), 1);

        return "{$baseKey}:{$version}:{$name}";
    }
}
