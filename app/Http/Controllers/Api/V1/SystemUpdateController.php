<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\SystemUpdate;
use App\Services\SiteSettingService;
use App\Services\SystemUpdateService;
use App\Services\UpdateFeedService;
use App\Support\Runtime\RuntimeLicensedPackageUpdater;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

class SystemUpdateController extends Controller
{
    public function __construct(
        protected SystemUpdateService $systemUpdateService,
        protected UpdateFeedService $updateFeedService,
        protected RuntimeLicensedPackageUpdater $packageUpdater,
    ) {}

    public function overview(Request $request): JsonResponse
    {
        $this->ensureAdminAccess($request);

        $perPage = max(1, min(50, (int) $request->query('per_page', 15)));
        $logsPage = max(1, (int) $request->query('logs_page', 1));

        return response()->json([
            'status' => true,
            'current_version' => $this->systemUpdateService->currentVersion(),
            'latest_version' => $this->updateFeedService->latestRelease()['version'] ?? $this->systemUpdateService->currentVersion(),
            'has_purchase_code' => $this->storedPurchaseCode() !== '',
            'purchase_code_masked' => $this->maskedPurchaseCode(),
            'logs' => SystemUpdate::query()->latest()->paginate($perPage, ['*'], 'logs_page', $logsPage),
        ]);
    }

    public function check(Request $request): JsonResponse
    {
        $this->ensureAdminAccess($request);

        $validated = $request->validate([
            'purchase_code' => ['nullable', 'string'],
        ]);

        $payload = $this->resolveUpdatePayload($this->resolvePurchaseCode($validated['purchase_code'] ?? null));

        return response()->json($payload);
    }

    public function manual(Request $request): JsonResponse
    {
        $this->ensureAdminAccess($request);

        $validated = $request->validate([
            'package' => ['required', 'file', 'mimes:zip', 'max:512000'],
        ]);

        $uploadedFile = $validated['package'];

        try {
            $result = $this->systemUpdateService->installFromZip($uploadedFile->getRealPath(), 'manual', $request->user(), $request);
            $result = $this->packageUpdater->appendToUpdateResult($result, $request->getHost());

            return response()->json($result);
        } catch (Throwable $exception) {
            return response()->json([
                'status' => false,
                'message' => $exception->getMessage(),
            ], 422);
        }
    }

    public function auto(Request $request): JsonResponse
    {
        $this->ensureAdminAccess($request);

        $validated = $request->validate([
            'purchase_code' => ['nullable', 'string'],
        ]);

        $payload = $this->resolveUpdatePayload($this->resolvePurchaseCode($validated['purchase_code'] ?? null));

        // return response()->json($payload);

        if (! ($payload['status'] ?? false) || empty($payload['download_url'])) {
            return response()->json($payload, 422);
        }

        $downloadedZip = storage_path('app/updates/download_'.uniqid('', true).'.zip');
        File::ensureDirectoryExists(dirname($downloadedZip));

        try {
            $response = Http::timeout((int) config('system_updates.download_timeout', 120))
                ->sink($downloadedZip)
                ->get($payload['download_url']);

            if (! $response->successful()) {
                throw new RuntimeException('Unable to download the update package from the update server.');
            }

            $result = $this->systemUpdateService->installFromZip($downloadedZip, 'auto', $request->user(), $request);
            $result = $this->packageUpdater->appendToUpdateResult($result, $request->getHost());

            return response()->json($result);
        } catch (Throwable $exception) {
            return response()->json([
                'status' => false,
                'message' => $exception->getMessage(),
            ], 422);
        } finally {
            if (File::exists($downloadedZip)) {
                File::delete($downloadedZip);
            }
        }
    }

    public function rollback(Request $request, SystemUpdate $systemUpdate): JsonResponse
    {
        $this->ensureAdminAccess($request);

        try {
            $result = $this->systemUpdateService->rollback($systemUpdate);

            return response()->json($result);
        } catch (Throwable $exception) {
            return response()->json([
                'status' => false,
                'message' => $exception->getMessage(),
            ], 422);
        }
    }

    protected function ensureAdminAccess(Request $request): void
    {
        $user = $request->user();

        abort_unless(
            $user
            && ($user->user_type === 'admin' || $user->isSuperAdmin() || $user->roles()->whereIn('slug', ['admin', 'super-admin'])->exists()),
            403,
            'Only admin users can access the system updater.'
        );
    }

    protected function resolveUpdatePayload(string $purchaseCode): array
    {
        $authorApiUrl = trim((string) config('system_updates.author_api_url', ''));
        $currentVersion = $this->systemUpdateService->currentVersion();
        $currentDomain = $this->currentDomain();

        if ($authorApiUrl !== '') {
            $response = Http::timeout((int) config('system_updates.download_timeout', 120))
                ->acceptJson()
                ->post($authorApiUrl, [
                    'purchase_code' => $purchaseCode,
                    'domain' => $currentDomain,
                    'current_version' => $currentVersion,
                    'customer_name' => (string) site_settings('site_name', ''),
                    'customer_email' => null,
                ]);

            if (! $response->successful()) {
                if ($response->status() === 422) {
                    $payload = $response->json();
                    $errors = is_array($payload['errors'] ?? null) ? $payload['errors'] : [];

                    throw ValidationException::withMessages(
                        $errors !== [] ? $errors : ['update' => [$payload['message'] ?? 'The update server rejected this request.']]
                    );
                }

                throw new RuntimeException($response->json('message') ?: 'Unable to check the update server right now.');
            }

            return $response->json();
        }

        return $this->updateFeedService->buildNextReleasePayload($currentVersion, $purchaseCode, $currentDomain);
    }

    protected function resolvePurchaseCode(?string $purchaseCode): string
    {
        $purchaseCode = trim((string) $purchaseCode);

        if ($purchaseCode !== '') {
            SiteSettingService::updateOrCreate('purchase_code', $purchaseCode);

            return $purchaseCode;
        }

        $storedPurchaseCode = $this->storedPurchaseCode();

        if ($storedPurchaseCode !== '') {
            return $storedPurchaseCode;
        }

        throw ValidationException::withMessages([
            'purchase_code' => ['Purchase code is required before checking or installing updates.'],
        ]);
    }

    protected function storedPurchaseCode(): string
    {
        return trim((string) site_settings('purchase_code', ''));
    }

    protected function maskedPurchaseCode(): ?string
    {
        $purchaseCode = $this->storedPurchaseCode();

        if ($purchaseCode === '') {
            return null;
        }

        if (strlen($purchaseCode) <= 8) {
            return str_repeat('*', strlen($purchaseCode));
        }

        return substr($purchaseCode, 0, 4).str_repeat('*', max(strlen($purchaseCode) - 8, 4)).substr($purchaseCode, -4);
    }

    protected function currentDomain(): string
    {
        $domainSource = trim((string) site_settings('site_url', config('app.url', '')));

        if ($domainSource === '') {
            return '';
        }

        if (! str_contains($domainSource, '://')) {
            $domainSource = 'https://'.$domainSource;
        }

        return strtolower((string) parse_url($domainSource, PHP_URL_HOST));
    }
}
