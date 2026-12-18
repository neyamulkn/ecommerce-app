<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use App\Support\Runtime\AuthorityRejectedException;
use App\Support\Runtime\RuntimePackageCatalog;
use App\Support\Runtime\RuntimePackageType;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use RuntimeException;

class RuntimePackageCatalogController extends Controller
{
    public function __invoke(Request $request, RuntimePackageCatalog $catalog): JsonResponse
    {
        try {
            $result = $catalog->get($request->getHost(), $request->boolean('force'));
        } catch (AuthorityRejectedException) {
            return ApiResponse::error('This installation is no longer authorized.', 403);
        } catch (RuntimeException $exception) {
            return ApiResponse::error($exception->getMessage(), 503);
        }

        $type = RuntimePackageType::fromRequest($request);
        $label = $type;
        $items = collect($result[RuntimePackageType::collection($type)])
            ->map(fn (array $package): array => $this->catalogItem($package, $label))
            ->filter(fn (array $package): bool => $package['slug'] !== '')
            ->values();

        return ApiResponse::success([
            'revision' => $result['revision'],
            'cached' => $result['cached'],
            'items' => $items,
        ]);
    }

    private function catalogItem(array $package, string $label): array
    {
        $entitled = (bool) ($package['entitled'] ?? false);
        $expired = (bool) ($package['expired'] ?? false);
        $canClaim = (bool) ($package['can_claim'] ?? false);
        $installable = ! $expired && (bool) ($package['can_install'] ?? false);
        $packageStatus = (string) ($package['status'] ?? 'published');
        $priceType = (float) ($package['price'] ?? 0) > 0 ? 'paid' : 'free';

        return [
            'slug' => (string) ($package['slug'] ?? ''),
            'name' => (string) ($package['name'] ?? ''),
            'description' => $package['description'] ?? null,
            'summary' => $package['summary'] ?? null,
            'features' => $package['features'] ?? [],
            'release_notes' => $package['release_notes'] ?? null,
            'current_version' => (string) ($package['latest_version'] ?? '1.0.0'),
            'package_size_bytes' => $package['package_size_bytes'] ?? null,
            'module_slug' => $package['module_slug'] ?? null,
            'parent_module_name' => $package['parent_module_name'] ?? null,
            'minimum_app_version' => $package['minimum_app_version'] ?? null,
            'last_updated' => $package['last_updated'] ?? null,
            'expires_at' => $package['expires_at'] ?? null,
            'status' => $expired ? 'expired' : ($packageStatus === 'coming_soon' ? 'coming_soon' : 'available'),
            'coming_soon' => $packageStatus === 'coming_soon',
            'visibility' => $package['visibility'] ?? 'public',
            'price_type' => $priceType,
            'price' => $package['price'] ?? '0.00',
            'currency' => $package['currency'] ?? 'USD',
            'logo_url' => $package['logo_url'] ?? null,
            // A theme's page screenshots from the portal, for the store's details window.
            'screenshots' => collect((array) ($package['screenshots'] ?? []))
                ->filter(fn ($shot): bool => is_array($shot) && preg_match('#^https?://#', (string) ($shot['image'] ?? '')) === 1)
                ->map(fn (array $shot): array => [
                    'label' => (string) ($shot['label'] ?? ''),
                    'image' => (string) $shot['image'],
                    'thumb' => preg_match('#^https?://#', (string) ($shot['thumb'] ?? '')) === 1 ? (string) $shot['thumb'] : (string) $shot['image'],
                ])
                ->values()
                ->all(),
            'purchase_url' => $package['purchase_url'] ?? null,
            'checkout_url' => $package['checkout_url'] ?? null,
            'request_demo_url' => $package['request_demo_url'] ?? null,
            'purchase_label' => $package['purchase_label'] ?? ($priceType === 'paid' ? 'Contact Us' : null),
            'purchased' => $entitled,
            'has_license' => $entitled && ! $expired,
            'can_claim' => $canClaim,
            'can_install' => $installable,
            'request_access' => ! $entitled && ! $canClaim,
            'purchase_message' => $expired
                ? 'This '.$label.' entitlement has expired.'
                : ($entitled
                    ? ($installable ? null : 'Your access is active; the package has not been published yet.')
                    : ($canClaim
                        ? 'This free '.$label.' will be added to your license automatically when installed.'
                        : 'Contact the author to add this '.$label.' to your license.')),
        ];
    }
}
