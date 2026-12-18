<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\CurrencyRequest;
use App\Http\Requests\UpdateCurrencyRateApiRequest;
use App\Http\Resources\CurrencyResource;
use App\Models\Currency;
use App\Services\CurrencyRateApiService;
use App\Services\CurrencyService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CurrencyController extends Controller
{
    public function __construct(
        private readonly CurrencyService $currencies,
        private readonly CurrencyRateApiService $rateApi,
    ) {}

    public function publicSettings(): JsonResponse
    {
        $defaultCurrency = $this->currencies->defaultCurrency();

        return ApiResponse::success([
            'default_currency' => $defaultCurrency ? new CurrencyResource($defaultCurrency) : null,
            'currencies' => CurrencyResource::collection($this->currencies->activeCurrencies()),
        ], 'Currency settings retrieved successfully.');
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorizeSettings($request, 'settings');

        $paginator = $this->currencies->list([
            'search' => (string) $request->query('search', ''),
            'status' => (string) $request->query('status', ''),
            'per_page' => min((int) $request->query('per_page', 15), 100),
        ]);

        return ApiResponse::paginated(
            $paginator,
            CurrencyResource::collection($paginator->items()),
            'Currencies retrieved successfully.'
        );
    }

    public function options(Request $request): JsonResponse
    {
        $this->authorizeSettings($request, 'settings');

        return ApiResponse::success([
            'items' => $this->currencies->options(),
        ]);
    }

    public function store(CurrencyRequest $request): JsonResponse
    {
        $this->authorizeSettings($request, 'settings-edit');

        return ApiResponse::success(
            new CurrencyResource($this->currencies->create($request->validated())),
            'Currency added successfully.',
            201
        );
    }

    public function update(CurrencyRequest $request, Currency $currency): JsonResponse
    {
        $this->authorizeSettings($request, 'settings-edit');

        return ApiResponse::success(
            new CurrencyResource($this->currencies->update($currency, $request->validated())),
            'Currency updated successfully.'
        );
    }

    public function destroy(Request $request, Currency $currency): JsonResponse
    {
        $this->authorizeSettings($request, 'settings-edit');

        $this->currencies->delete($currency);

        return ApiResponse::success(message: 'Currency deleted successfully.');
    }

    public function setBase(Request $request, Currency $currency): JsonResponse
    {
        $this->authorizeSettings($request, 'settings-edit');

        $currency = $this->currencies->setBase($currency);
        $switched = collect($this->currencies->lastCurrencySwitch())
            ->filter(fn (array $row): bool => $row['switched'] > 0)
            ->map(fn (array $row): string => "{$row['label']}: {$row['switched']}")
            ->implode(', ');

        return ApiResponse::success(
            new CurrencyResource($currency),
            'Default currency updated successfully.'.($switched !== '' ? " Prices now show in {$currency->code} ({$switched})." : '')
        );
    }

    public function rateApiSettings(Request $request): JsonResponse
    {
        $this->authorizeSettings($request, 'settings');

        return ApiResponse::success($this->rateApi->settings());
    }

    public function updateRateApiSettings(UpdateCurrencyRateApiRequest $request): JsonResponse
    {
        $this->authorizeSettings($request, 'settings-edit');

        return ApiResponse::success($this->rateApi->save($request->validated()), 'Exchange rate API settings saved.');
    }

    public function syncRates(Request $request): JsonResponse
    {
        $this->authorizeSettings($request, 'settings-edit');
        $result = $this->rateApi->sync();

        return ApiResponse::success($result['settings'], $result['message']);
    }

    private function authorizeSettings(Request $request, string $permission): void
    {
        $user = $request->user();

        abort_unless(
            $user && ($user->hasPermission($permission) || $user->hasPermission('settings-edit')),
            403,
            'You do not have permission to manage currencies.'
        );
    }
}
