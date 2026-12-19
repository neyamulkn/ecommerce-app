<?php

namespace Modules\MultiVendor\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Modules\MultiVendor\Http\Requests\LoginSellerRequest;
use Modules\MultiVendor\Http\Requests\RegisterSellerRequest;
use Modules\MultiVendor\Http\Requests\UpdateSellerPreferencesRequest;
use Modules\MultiVendor\Models\Seller;
use Modules\MultiVendor\Services\SellerNavigationService;
use Modules\MultiVendor\Services\SellerPermissionService;
use Modules\MultiVendor\Services\SellerPortalAccountService;
use Modules\MultiVendor\Services\SellerPortalSettings;

class SellerPortalAuthController extends Controller
{
    public function __construct(
        private readonly SellerPermissionService $permissions,
        private readonly SellerNavigationService $navigation,
        private readonly SellerPortalSettings $portalSettings,
    ) {}

    public function settings(SellerPortalSettings $settings): JsonResponse
    {
        return ApiResponse::success($settings->all());
    }

    public function register(
        RegisterSellerRequest $request,
        SellerPortalAccountService $accounts,
        SellerPortalSettings $settings,
    ): JsonResponse {
        $accounts->register($request->validated());

        $configuration = $settings->all();
        $message = match (true) {
            $configuration['require_email_verification'] && $configuration['require_admin_approval'] => 'Account created. Verify your email while your shop awaits approval.',
            $configuration['require_email_verification'] => 'Account created. Verify your email before signing in.',
            $configuration['require_admin_approval'] => 'Account created. Your shop is waiting for admin approval.',
            default => 'Account created. You can now sign in.',
        };

        return ApiResponse::success(null, $message, 201);
    }

    public function login(LoginSellerRequest $request, SellerPortalAccountService $accounts): JsonResponse
    {
        $seller = $accounts->authenticate($request->validated('email'), $request->validated('password'));

        if ($request->boolean('remember')) {
            Auth::guard('seller')->setRememberDuration(30 * 24 * 60);
        }
        Auth::guard('seller')->login($seller->user, $request->boolean('remember'));
        $request->session()->regenerate();
        $request->session()->put('seller_active_id', $seller->id);

        return ApiResponse::success($this->payload($seller), 'Signed in.');
    }

    public function resendVerification(Request $request, SellerPortalAccountService $accounts): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'email']]);
        $accounts->resendVerification(strtolower(trim($data['email'])));

        return ApiResponse::success(null, 'If the email needs verification, a new link has been sent.');
    }

    public function me(Request $request, SellerPortalAccountService $accounts): JsonResponse
    {
        return ApiResponse::success($this->payload($accounts->activeSeller($request->user('seller'))));
    }

    public function updatePreferences(
        UpdateSellerPreferencesRequest $request,
        SellerPortalAccountService $accounts,
    ): JsonResponse {
        $seller = $accounts->activeSeller($request->user('seller'));
        $data = $request->validated();
        if (array_key_exists('accepts_cod', $data)) {
            abort_unless($this->portalSettings->sellersChooseCod(), 403, 'Cash on delivery is managed by the marketplace.');
            $seller->update(['accepts_cod' => $data['accepts_cod']]);
        }
        if (array_key_exists('timezone', $data)) {
            $seller->user->forceFill(['timezone' => $data['timezone']])->save();
            $seller->setRelation('user', $seller->user->fresh());
        }

        return ApiResponse::success($this->payload($seller), 'Preferences updated.');
    }

    public function logout(Request $request): JsonResponse
    {
        Auth::guard('seller')->logout();
        $request->session()->migrate(true);
        $request->session()->regenerateToken();

        return ApiResponse::success(null, 'Signed out.');
    }

    public function switchWorkspace(Request $request, SellerPortalAccountService $accounts): JsonResponse
    {
        $data = $request->validate(['seller_id' => ['required', 'integer']]);
        $seller = $accounts->switchSeller($request->user('seller'), (int) $data['seller_id']);

        return ApiResponse::success($this->payload($seller), 'Seller workspace changed.');
    }

    private function payload(Seller $seller): array
    {
        $permissionKeys = $this->permissions->keysFor($seller, $seller->user);
        $isOwner = $this->permissions->isOwner($seller, $seller->user);

        return [
            'id' => $seller->id,
            'display_name' => $seller->display_name,
            'status' => $seller->status,
            'accepts_cod' => $seller->accepts_cod,
            'can_choose_cod' => $this->portalSettings->sellersChooseCod(),
            'permission_keys' => $permissionKeys,
            'is_owner' => $isOwner,
            'navigation' => $this->navigation->forPermissions($permissionKeys, $isOwner),
            'workspaces' => collect(app(SellerPortalAccountService::class)->availableSellers($seller->user))
                ->map(fn (Seller $workspace): array => [
                    'id' => $workspace->id,
                    'display_name' => $workspace->display_name,
                    'is_owner' => (int) $workspace->user_id === (int) $seller->user->id,
                ])->values()->all(),
            'user' => [
                'id' => $seller->user->id,
                'name' => $seller->user->name,
                'email' => $seller->user->email,
                'timezone' => $seller->user->timezone,
            ],
        ];
    }
}
