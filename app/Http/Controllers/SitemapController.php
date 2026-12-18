<?php

namespace App\Http\Controllers;

use App\Services\Seo\SitemapGenerator;
use Illuminate\Http\Response;

class SitemapController extends Controller
{
    public function index(SitemapGenerator $sitemap): Response
    {
        abort_unless($this->sitemapEnabled(), 404);

        return $this->xmlResponse($sitemap->indexXml());
    }

    public function show(SitemapGenerator $sitemap, string $provider, int $page): Response
    {
        abort_unless($this->sitemapEnabled(), 404);

        return $this->xmlResponse($sitemap->childXml($provider, $page));
    }

    private function xmlResponse(string $xml): Response
    {
        return response($xml, 200)
            ->header('Content-Type', 'application/xml; charset=UTF-8');
    }

    private function sitemapEnabled(): bool
    {
        return (bool) data_get(site_settings('seo_settings', [], null, true), 'enable_sitemap', true);
    }
}
