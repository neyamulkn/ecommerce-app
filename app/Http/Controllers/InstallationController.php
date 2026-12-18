<?php

namespace App\Http\Controllers;

use App\Http\Requests\Installation\ActivateRuntimeRequest;
use App\Http\Requests\Installation\ConfigureApplicationRequest;
use App\Http\Requests\Installation\CreateAdministratorRequest;
use App\Services\Installation\EnvironmentWriterService;
use App\Services\Installation\InstallationService;
use App\Services\Installation\ServerRequirementService;
use App\Support\Runtime\AuthorityClient;
use App\Support\Runtime\AuthorityRateLimitedException;
use App\Support\Runtime\AuthorityRejectedException;
use App\Support\Runtime\CertificateVerifier;
use App\Support\Runtime\LocalInstallMode;
use App\Support\Runtime\RuntimeAccess;
use App\Support\Runtime\RuntimeEntitlementReconciler;
use App\Support\Runtime\RuntimeState;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Cookie;
use Throwable;

class InstallationController extends Controller
{
    private const STEPS = ['welcome', 'requirements', 'authority', 'configuration', 'administrator', 'complete'];

    private const COMPLETION_WINDOW_MINUTES = 10;

    private const COMPLETION_COOKIE = 'installer_completion_access';

    public function __construct(
        private readonly RuntimeState $state,
        private readonly CertificateVerifier $verifier,
        private readonly ServerRequirementService $requirements,
        private readonly RuntimeAccess $access,
        private readonly RuntimeEntitlementReconciler $entitlementReconciler,
    ) {}

    public function show(Request $request, string $step = 'welcome'): Response|RedirectResponse
    {
        if (config('session.secure') && ! $request->isSecure()) {
            return redirect()->secure($request->getRequestUri());
        }

        $state = $this->state->initialize();
        $localInstall = LocalInstallMode::enabled();
        $steps = $this->steps();

        // Local installs have no License step: send it on to the next one.
        if ($localInstall && $step === 'authority') {
            return redirect()->route('install.show', ['step' => 'configuration']);
        }

        $step = in_array($step, $steps, true) ? $step : 'welcome';
        $certificatePayload = $localInstall ? [] : $this->verifiedCertificatePayload($request);
        $certificateValid = $certificatePayload !== null;
        $isInstalled = ($state['status'] ?? null) === 'installed';
        $accessUsable = $certificateValid
            && ($localInstall || ! $isInstalled || $this->access->isUsable($state, $request));

        if ($isInstalled && $accessUsable && $step !== 'complete') {
            if ($request->is('install')) {
                return redirect('/');
            }

            return redirect()->route('install.show', ['step' => 'complete']);
        }

        if (! in_array($step, ['welcome', 'requirements'], true) && ! $this->requirements->passes()) {
            return redirect()->route('install.show', ['step' => 'requirements']);
        }

        if ($isInstalled && ! $accessUsable && $step !== 'authority' && $this->requirements->passes()) {
            return redirect()->route('install.show', ['step' => 'authority']);
        }

        if (in_array($step, ['configuration', 'administrator'], true) && ! $certificateValid) {
            return redirect()->route('install.show', ['step' => 'authority']);
        }

        if ($step === 'administrator' && ($state['status'] ?? null) !== 'configured') {
            return redirect()->route('install.show', ['step' => 'configuration']);
        }

        if ($step === 'complete' && ($state['status'] ?? null) !== 'installed') {
            return redirect()->route('install.show', ['step' => 'requirements']);
        }

        if ($step === 'complete' && ! $this->canViewCompletion($request, $state)) {
            return redirect('/');
        }

        $rateLimitUntil = (int) $request->session()->get('installer_rate_limited_until', 0);
        $rateLimitSeconds = max(0, $rateLimitUntil - now()->timestamp);

        if ($rateLimitSeconds === 0) {
            $request->session()->forget('installer_rate_limited_until');
        }

        $administratorPassword = $step === 'complete'
            ? $request->cookie('installer_admin_password')
            : null;

        if ($administratorPassword !== null) {
            Cookie::queue(Cookie::forget('installer_admin_password', '/install'));
        }

        return response()->view('installer.index', [
            'step' => $step,
            'steps' => $steps,
            'licenseStep' => ! $localInstall,
            'state' => Arr::except($state, ['license_key']),
            'requirements' => $this->requirements->report(),
            'requirementsPassed' => $this->requirements->passes(),
            'accessUsable' => $accessUsable,
            'licenseDetails' => $step === 'authority' && $accessUsable ? $certificatePayload : [],
            'detectedDomain' => $request->getHost(),
            'rateLimitSeconds' => $rateLimitSeconds,
            'administratorEmail' => $step === 'complete'
                ? $request->cookie('installer_admin_email')
                : null,
            'administratorPassword' => $administratorPassword,
        ])->header('Cache-Control', 'no-store, private');
    }

    public function activate(ActivateRuntimeRequest $request, AuthorityClient $authority): RedirectResponse
    {
        if (! $this->requirements->passes()) {
            return back()->with('error', 'Resolve the required server checks before activation.');
        }

        $state = $this->state->initialize();

        try {
            $activation = $authority->activate([
                ...$request->validated(),
                'domain' => $request->getHost(),
                'installation_id' => $state['installation_id'],
                'client_ip' => $request->ip(),
                'browser_user_agent' => $request->userAgent(),
            ]);

            $currentStatus = (string) ($state['status'] ?? '');
            $nextStatus = match ($currentStatus) {
                'installed' => 'installed',
                'configured' => 'configured',
                default => 'activated',
            };
            $updates = [
                'status' => $nextStatus,
                'certificate' => $activation['certificate'],
                'signature' => $activation['signature'],
                'activated_at' => now()->toIso8601String(),
                'authority_reference' => $activation['payload']['activation_id'] ?? null,
                'entitlements' => array_values($activation['payload']['entitlements'] ?? ['core']),
                'packages' => array_values($activation['payload']['packages'] ?? []),
                'package_catalog' => null,
                'access_code_hint' => substr($request->string('access_code')->toString(), -4),
                'license_key' => $request->string('access_code')->toString(),
                'license_email' => $request->filled('customer_email')
                    ? strtolower($request->string('customer_email')->toString())
                    : null,
            ];

            if ($nextStatus === 'installed') {
                $now = time();
                $updates['validation'] = $this->access->snapshot(
                    $activation['payload'],
                    $activation['certificate'],
                    $activation['signature'],
                    $request->getHost(),
                );
                $updates['heartbeat'] = [
                    'last_success_at' => $now,
                    'last_attempt_at' => $now,
                    'next_check_at' => $now + (max(1, (int) config('runtime.heartbeat_interval_hours', 12)) * 3600),
                    'failed_attempts' => 0,
                    'last_result' => 'activated',
                ];
            }

            if ($nextStatus === 'installed') {
                $this->entitlementReconciler->reconcile((array) ($activation['payload']['packages'] ?? []));
            }

            $this->state->merge($updates);

            if ($nextStatus === 'installed') {
                return redirect('/')->with('success', 'Installation access restored.');
            }

            $nextStep = match ($nextStatus) {
                'configured' => 'administrator',
                default => 'configuration',
            };

            return redirect()
                ->route('install.show', ['step' => $nextStep])
                ->with('success', 'Installation access verified successfully.');
        } catch (AuthorityRateLimitedException $exception) {
            $request->session()->put(
                'installer_rate_limited_until',
                now()->addSeconds($exception->retryAfter)->timestamp,
            );

            return back()
                ->withInput($request->safe()->except('access_code'));
        } catch (AuthorityRejectedException $exception) {
            return back()
                ->withInput($request->safe()->except('access_code'))
                ->with('error', $exception->getMessage());
        } catch (Throwable $exception) {
            report($exception);

            return back()
                ->withInput($request->safe()->except('access_code'))
                ->with('error', 'License verification service is temporarily unavailable. Please try again later.');
        }
    }

    public function configure(
        ConfigureApplicationRequest $request,
        EnvironmentWriterService $environment,
    ): RedirectResponse {
        if (! $this->certificateIsValid($request)) {
            return redirect()->route('install.show', ['step' => 'authority'])
                ->with('error', 'Verify installation access before configuring the application.');
        }

        $validated = $request->validated();

        try {
            $environment->testDatabase([
                'host' => $validated['db_host'],
                'port' => $validated['db_port'],
                'database' => $validated['db_database'],
                'username' => $validated['db_username'],
                'password' => $validated['db_password'] ?? '',
            ]);
            $environment->writeApplicationConfiguration($validated);
            $this->state->merge([
                'status' => 'configured',
                'configured_at' => now()->toIso8601String(),
                'application' => [
                    'name' => $validated['app_name'],
                    'url' => rtrim($validated['app_url'], '/'),
                ],
            ]);

            return redirect()->route('install.show', ['step' => 'administrator'])
                ->with('success', 'Application and database configuration saved.');
        } catch (Throwable $exception) {
            report($exception);

            return back()->withInput($request->safe()->except('db_password'))->with('error', $exception->getMessage());
        }
    }

    public function finalize(
        CreateAdministratorRequest $request,
        InstallationService $installation,
    ): RedirectResponse {
        try {
            $installation->finalize($request->validated(), $request->getHost());
            $installationId = (string) ($this->state->read()['installation_id'] ?? '');
            $completionExpiresAt = now()->addMinutes(self::COMPLETION_WINDOW_MINUTES)->timestamp;

            return redirect()->route('install.show', ['step' => 'complete'])
                ->with('success', 'Application installed successfully.')
                ->withCookie(cookie(
                    self::COMPLETION_COOKIE,
                    $installationId.'|'.$completionExpiresAt,
                    self::COMPLETION_WINDOW_MINUTES,
                    '/install',
                    null,
                    $request->isSecure(),
                    true,
                    false,
                    'strict',
                ))
                ->withCookie(cookie(
                    'installer_admin_email',
                    strtolower($request->string('email')->toString()),
                    10,
                    '/install',
                    null,
                    $request->isSecure(),
                    true,
                    false,
                    'strict',
                ))
                ->withCookie(cookie(
                    'installer_admin_password',
                    $request->string('password')->toString(),
                    5,
                    '/install',
                    null,
                    $request->isSecure(),
                    true,
                    false,
                    'strict',
                ));
        } catch (AuthorityRejectedException $exception) {
            report($exception);

            return redirect()
                ->route('install.show', ['step' => 'authority', 'reauthorize' => 1])
                ->with('error', 'This installation is no longer authorized. Verify the license again to continue.');
        } catch (Throwable $exception) {
            report($exception);

            return back()->withInput($request->safe()->except(['password', 'password_confirmation']))
                ->with('error', 'Installation could not be completed. '.$exception->getMessage());
        }
    }

    private function canViewCompletion(Request $request, array $state): bool
    {
        $access = $request->cookie(self::COMPLETION_COOKIE);

        if (! is_string($access)) {
            return false;
        }

        [$installationId, $expiresAt] = array_pad(explode('|', $access, 2), 2, '');
        $expectedId = (string) ($state['installation_id'] ?? '');

        return $expectedId !== ''
            && hash_equals($expectedId, $installationId)
            && ctype_digit($expiresAt)
            && (int) $expiresAt > now()->timestamp;
    }

    /** @return list<string> the installer steps, without License for a local install */
    private function steps(): array
    {
        return LocalInstallMode::enabled()
            ? array_values(array_diff(self::STEPS, ['authority']))
            : self::STEPS;
    }

    private function certificateIsValid(Request $request): bool
    {
        return LocalInstallMode::enabled() || $this->verifiedCertificatePayload($request) !== null;
    }

    /**
     * @return array<string, mixed>|null
     */
    private function verifiedCertificatePayload(Request $request): ?array
    {
        $state = $this->state->read();

        if (empty($state['certificate']) || empty($state['signature']) || empty($state['installation_id'])) {
            return null;
        }

        try {
            return $this->verifier->verify(
                (string) $state['certificate'],
                (string) $state['signature'],
                $request->getHost(),
                (string) $state['installation_id'],
                ($state['status'] ?? null) === 'installed',
            );
        } catch (Throwable) {
            return null;
        }
    }
}
