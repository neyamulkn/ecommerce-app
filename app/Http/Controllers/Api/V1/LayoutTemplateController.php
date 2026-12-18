<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\Builder\DetailsBuilderService;
use App\Services\Theme\ActiveTheme;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class LayoutTemplateController extends Controller
{
    private const CONTEXTS = ['site-header', 'site-footer'];

    public function show(
        Request $request,
        DetailsBuilderService $templates,
        string $context
    ): JsonResponse {
        abort_unless(in_array($context, self::CONTEXTS, true), 404);

        $locale = trim((string) $request->query('locale', defaultLang())) ?: defaultLang();
        $layout = $templates->publishedTemplateLayout($context, $locale);
        $etag = hash('sha256', implode('|', [
            ActiveTheme::key(),
            $context,
            $locale,
            (string) ($layout['version'] ?? '1'),
        ]));
        $response = ApiResponse::success($layout, 'Layout template retrieved successfully.')
            ->setEtag($etag)
            ->header('Cache-Control', 'public, no-cache, must-revalidate');
        $response->isNotModified($request);

        return $response;
    }
}
