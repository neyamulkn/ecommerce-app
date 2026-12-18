<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ForgotAdminPasswordRequest;
use App\Http\Requests\Admin\ResetAdminPasswordRequest;
use App\Models\ActivityTimeline;
use App\Models\User;
use App\Services\ActivityTimelineService;
use App\Services\Auth\AdminPasswordResetService;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Throwable;

class AdminAuthController extends Controller
{
    public function __construct(
        private readonly ActivityTimelineService $activityTimelineService,
        private readonly AdminPasswordResetService $passwordResets,
    ) {}

    public function forgotPassword(ForgotAdminPasswordRequest $request): JsonResponse
    {
        try {
            $this->passwordResets->requestResetLink($request->validated('email'));
        } catch (Throwable $exception) {
            report($exception);
        }

        return ApiResponse::success(
            message: 'If an active administrator account uses this email, a password reset link has been sent. Please check your inbox and spam folder.',
        );
    }

    public function resetPassword(ResetAdminPasswordRequest $request): JsonResponse
    {
        $this->passwordResets->resetPassword($request->validated());

        return ApiResponse::success(
            message: 'Password reset successfully. You can now sign in.',
        );
    }

    public function cookielogin(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
            'password' => 'required',
        ]);

        $user = User::where('email', $request->email)->first();

        if (! $user || $user->status !== 'active' || ! Hash::check($request->password, $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['The provided credentials are incorrect.'],
            ]);
        }

        $user->forceFill(['last_login_at' => now()])->save();
        $this->activityTimelineService->record(
            eventKey: 'auth.login_succeeded',
            subject: $user,
            moduleKey: 'auth',
            title: 'Admin Login Successful',
            description: 'An administrator session was started.',
            userId: $user->id,
            group: 'security',
            type: 'login_succeeded',
        );

        return response()->json(['message' => 'Login successful']);
    }

    // Mobile App (Token-based)
    public function login(Request $request)
    {
        $validator = Validator($request->all(), [
            'email' => 'required|email',
            'password' => 'required',
            'remember' => 'sometimes|boolean',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'status' => false,
                'errors' => $validator->errors(),
            ], 422);
        }

        $user = User::where('email', $request->email)->first();
        if (! $user || ! Hash::check($request->password, $user->password)) {
            $identifier = $request->string('email')->toString();
            $this->activityTimelineService->record(
                eventKey: 'auth.login_failed',
                moduleKey: 'auth',
                title: 'Admin Login Failed',
                description: 'An unsuccessful administrator login attempt was detected.',
                group: 'security',
                type: 'login_failed',
                data: ['identifier' => $identifier],
                actorType: ActivityTimeline::ACTOR_GUEST,
                actorName: $identifier ?: 'Guest',
                severity: ActivityTimeline::SEVERITY_WARNING,
            );

            return response()->json([
                'status' => false,
                'message' => 'Invalid credentials',
            ], 401);
        }

        if ($request->hasSession()) {
            if ($request->boolean('remember')) {
                Auth::guard('web')->setRememberDuration(30 * 24 * 60);
            }
            Auth::guard('web')->login($user, $request->boolean('remember'));
            $request->session()->regenerate();
            $token = null;
        } else {
            // Non-browser API clients keep their existing bearer-token flow.
            $token = $user->createToken('token')->plainTextToken;
        }

        $user->forceFill(['last_login_at' => now()])->save();

        $this->activityTimelineService->record(
            eventKey: 'auth.login_succeeded',
            subject: $user,
            moduleKey: 'auth',
            title: 'Admin Login Successful',
            description: 'An administrator session was started.',
            userId: $user->id,
            group: 'security',
            type: 'login_succeeded',
        );

        return response()->json([
            'status' => true,
            'message' => 'Login successful',
            'token' => $token,
            'data' => $this->authenticatedUserPayload($user),
        ]);
    }

    public function logout(Request $request)
    {
        if ($request->user()) {
            $this->activityTimelineService->record(
                eventKey: 'auth.logout',
                subject: $request->user(),
                moduleKey: 'auth',
                title: 'Admin Logged Out',
                description: 'The administrator ended all active API sessions.',
                userId: $request->user()->id,
                group: 'security',
                type: 'logout',
            );
            if ($request->hasSession() && Auth::guard('web')->check()) {
                Auth::guard('web')->logout();
                // Rotate the session without removing another portal's guard state.
                $request->session()->migrate(true);
                $request->session()->regenerateToken();
            } else {
                $request->user()->tokens()->delete();
            }
        }

        return response()->json(['message' => 'Logged out']);
    }

    public function user(Request $request)
    {
        return response()->json($this->authenticatedUserPayload($request->user()));
    }

    private function authenticatedUserPayload(User $user): array
    {
        $user->loadMissing('roles:id,name,slug');

        return array_merge($user->toArray(), [
            'is_super_admin' => $user->isSuperAdmin(),
            'permission_keys' => $user->isSuperAdmin() ? ['*'] : $user->getPermissionKeys(),
        ]);
    }
}
