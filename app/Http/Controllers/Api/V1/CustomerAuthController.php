<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\CustomerPortal\ExchangeSocialLoginRequest;
use App\Http\Requests\CustomerPortal\ForgotCustomerPasswordRequest;
use App\Http\Requests\CustomerPortal\LoginCustomerRequest;
use App\Http\Requests\CustomerPortal\RegisterCustomerRequest;
use App\Http\Requests\CustomerPortal\RequestCustomerContactChangeRequest;
use App\Http\Requests\CustomerPortal\RequestCustomerLoginOtpRequest;
use App\Http\Requests\CustomerPortal\ResetCustomerPasswordRequest;
use App\Http\Requests\CustomerPortal\UpdateCustomerPasswordRequest;
use App\Http\Requests\CustomerPortal\UpdateCustomerProfileRequest;
use App\Http\Requests\CustomerPortal\VerifyCustomerContactChangeRequest;
use App\Http\Requests\CustomerPortal\VerifyCustomerLoginOtpRequest;
use App\Http\Resources\CustomerPortal\CustomerAccountResource;
use App\Models\User;
use App\Services\CustomerPortal\CustomerAccountService;
use App\Services\CustomerPortal\CustomerContactChangeService;
use App\Services\CustomerPortal\CustomerLoginOtpService;
use App\Services\CustomerPortalSettingsService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class CustomerAuthController extends Controller
{
    public function __construct(
        private readonly CustomerAccountService $accounts,
        private readonly CustomerContactChangeService $contactChanges,
        private readonly CustomerLoginOtpService $loginOtp,
        private readonly CustomerPortalSettingsService $portalSettings,
    ) {}

    public function login(LoginCustomerRequest $request): JsonResponse
    {
        $user = $this->accounts->authenticate(
            $request->validated('identifier'),
            $request->validated('password'),
        );

        return response()->json([
            'success' => true,
            'status' => true,
            'message' => 'Login successful.',
            'token' => $user->createToken('customer-portal')->plainTextToken,
            'data' => (new CustomerAccountResource($user))->resolve($request),
        ]);
    }

    public function register(RegisterCustomerRequest $request): JsonResponse
    {
        $user = $this->accounts->register($request->validated());
        $requiresEmailVerification = $this->accounts->requiresEmailVerification();
        $requiresAdminApproval = $this->accounts->requiresAdminApproval();
        $requiresOtpLogin = ! $this->portalSettings->passwordLoginEnabled()
            && $this->portalSettings->otpLoginEnabled();
        $canSignIn = $user->status === 'active'
            && ! $requiresEmailVerification
            && ! $requiresOtpLogin;

        return response()->json([
            'success' => true,
            'message' => match (true) {
                $requiresEmailVerification && $requiresAdminApproval => 'Account created. Verify your email while your account awaits administrator approval.',
                $requiresEmailVerification => 'Account created. Please verify your email address before signing in.',
                $requiresAdminApproval => 'Account created and waiting for administrator approval.',
                $user->status !== 'active' => 'Account created but is not active yet. Please contact support.',
                default => 'Your customer account is ready.',
            },
            'token' => $canSignIn ? $user->createToken('customer-portal')->plainTextToken : null,
            'email_verification_required' => $requiresEmailVerification,
            'admin_approval_required' => $requiresAdminApproval,
            'activation_required' => $user->status !== 'active',
            'otp_login_required' => $requiresOtpLogin && $user->status === 'active',
            'data' => (new CustomerAccountResource($user))->resolve($request),
        ], 201);
    }

    public function requestLoginOtp(RequestCustomerLoginOtpRequest $request): JsonResponse
    {
        $data = $this->loginOtp->request(
            $request->validated('identifier'),
            $request->validated('delivery_channel'),
        );

        return ApiResponse::success($data, 'If an eligible account exists, a login code has been sent.');
    }

    public function verifyLoginOtp(VerifyCustomerLoginOtpRequest $request): JsonResponse
    {
        $user = $this->loginOtp->verify(
            $request->validated('identifier'),
            $request->validated('code'),
        );

        return response()->json([
            'success' => true,
            'status' => true,
            'message' => 'OTP login successful.',
            'token' => $user->createToken('customer-portal')->plainTextToken,
            'data' => (new CustomerAccountResource($user))->resolve($request),
        ]);
    }

    public function exchangeSocialLogin(ExchangeSocialLoginRequest $request): JsonResponse
    {
        $userId = Cache::pull('customer_social_login:'.$request->validated('code'));
        $user = $userId
            ? User::query()
                ->whereKey($userId)
                ->where('user_type', 'customer')
                ->where('status', 'active')
                ->whereHas('customer', fn ($query) => $query->where('portal_enabled', true))
                ->first()
            : null;

        if (! $user) {
            throw ValidationException::withMessages([
                'code' => ['This social login has expired or has already been used.'],
            ]);
        }

        $user->forceFill(['last_login_at' => now()])->save();
        $user->load('customer');

        return response()->json([
            'success' => true,
            'status' => true,
            'message' => 'Social login successful.',
            'token' => $user->createToken('customer-portal')->plainTextToken,
            'data' => (new CustomerAccountResource($user))->resolve($request),
        ]);
    }

    public function forgotPassword(ForgotCustomerPasswordRequest $request): JsonResponse
    {
        $this->accounts->requestPasswordReset($request->validated('email'));

        return ApiResponse::success(
            message: 'Please check your email. If an account exists for this email address, we have sent a password reset link. Please also check your spam folder.',
        );
    }

    public function resetPassword(ResetCustomerPasswordRequest $request): JsonResponse
    {
        $this->accounts->resetPassword($request->validated());

        return ApiResponse::success(message: 'Password reset successfully. You can now sign in.');
    }

    public function user(Request $request): JsonResponse
    {
        $user = $request->user()->load('customer');

        return ApiResponse::success(
            (new CustomerAccountResource($user))->resolve($request),
            'Customer account retrieved.',
        );
    }

    public function updateProfile(UpdateCustomerProfileRequest $request): JsonResponse
    {
        $user = $this->accounts->updateProfile($request->user(), $request->validated());

        return ApiResponse::success(
            (new CustomerAccountResource($user))->resolve($request),
            'Profile updated successfully.',
        );
    }

    public function requestContactChange(RequestCustomerContactChangeRequest $request): JsonResponse
    {
        $result = $this->contactChanges->request(
            $request->user(),
            $request->validated('type'),
            $request->validated('value'),
            $request->validated('delivery_channel'),
            $request->validated('purpose'),
        );

        if ($result['updated']) {
            return ApiResponse::success(
                (new CustomerAccountResource($result['account']))->resolve($request),
                ucfirst($request->validated('type')).' updated successfully.',
            );
        }

        return ApiResponse::success(
            $result,
            $request->validated('purpose') === 'verify'
                ? 'A verification code has been sent to your '.$request->validated('type').'.'
                : 'A verification code has been sent to the new '.$request->validated('type').'.',
        );
    }

    public function verifyContactChange(VerifyCustomerContactChangeRequest $request): JsonResponse
    {
        $user = $this->contactChanges->verify(
            $request->user(),
            $request->validated('type'),
            $request->validated('value'),
            $request->validated('code'),
            $request->validated('purpose'),
        );

        return ApiResponse::success(
            (new CustomerAccountResource($user))->resolve($request),
            $request->validated('purpose') === 'verify'
                ? ucfirst($request->validated('type')).' verified successfully.'
                : ucfirst($request->validated('type')).' updated and verified successfully.',
        );
    }

    public function updatePassword(UpdateCustomerPasswordRequest $request): JsonResponse
    {
        $this->accounts->updatePassword(
            $request->user(),
            $request->validated('current_password'),
            $request->validated('password'),
        );

        return ApiResponse::success(message: 'Password updated successfully.');
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()?->delete();

        return ApiResponse::success(message: 'Logged out successfully.');
    }

    public function resendEmailVerification(Request $request): JsonResponse
    {
        $this->accounts->resendEmailVerification($request->user());

        return ApiResponse::success(
            message: ! $this->accounts->requiresEmailVerification()
                ? 'Email verification is disabled for customer accounts.'
                : ($request->user()->hasVerifiedEmail()
                ? 'Your email address is already verified.'
                : 'A new verification link has been sent.'),
        );
    }

    public function sessions(Request $request): JsonResponse
    {
        return ApiResponse::success($this->accounts->sessions($request->user()));
    }

    public function revokeSession(Request $request, int $tokenId): JsonResponse
    {
        $this->accounts->revokeSession($request->user(), $tokenId);

        return ApiResponse::success(message: 'Session signed out successfully.');
    }

    public function revokeOtherSessions(Request $request): JsonResponse
    {
        $this->accounts->revokeOtherSessions($request->user());

        return ApiResponse::success(message: 'Other sessions signed out successfully.');
    }

    public function setupStatus(Request $request): JsonResponse
    {
        $validated = $request->validate(['token' => ['required', 'string', 'size:48']]);
        $user = User::query()->where('reset_key', $validated['token'])->where('user_type', 'customer')->first();

        if (! $user) {
            throw ValidationException::withMessages(['token' => ['This setup link is invalid or has already been used.']]);
        }

        return response()->json(['success' => true, 'data' => ['name' => $user->name, 'email' => $user->email]]);
    }

    public function setupPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'token' => ['required', 'string', 'size:48'],
            'password' => [
                'required',
                ...app(CustomerPortalSettingsService::class)->passwordValidationRules(),
                'confirmed',
            ],
        ]);

        $user = User::query()->where('reset_key', $validated['token'])->where('user_type', 'customer')->first();
        if (! $user) {
            throw ValidationException::withMessages(['token' => ['This setup link is invalid or has already been used.']]);
        }

        $user->forceFill(['password' => Hash::make($validated['password']), 'reset_key' => null, 'temp_password' => null, 'status' => 'active'])->save();
        $user->tokens()->delete();

        if ($user->customer) {
            $metadata = (array) $user->customer->metadata;
            $metadata['portal_setup'] = [...(array) ($metadata['portal_setup'] ?? []), 'status' => 'completed', 'completed_at' => now()->toISOString()];
            $user->customer->forceFill(['portal_enabled' => true, 'metadata' => $metadata])->save();
        }

        return response()->json(['success' => true, 'message' => 'Password set successfully. You can now log in.']);
    }
}
