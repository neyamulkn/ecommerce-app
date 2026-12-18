<?php

namespace App\Http\Middleware;

use App\Support\Runtime\CertificateVerifier;
use App\Support\Runtime\LocalInstallMode;
use App\Support\Runtime\RuntimeAccess;
use App\Support\Runtime\RuntimeHeartbeat;
use App\Support\Runtime\RuntimeState;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

class EnsureRuntimeReady
{
    public function __construct(
        private readonly RuntimeState $state,
        private readonly CertificateVerifier $verifier,
        private readonly RuntimeAccess $access,
        private readonly RuntimeHeartbeat $heartbeat,
    ) {}

    public function handle(Request $request, Closure $next): Response
    {
        if (app()->environment('testing')) {
            return $next($request);
        }

        if (! (bool) config('runtime.enabled', true)) {
            return $next($request);
        }

        $state = $this->state->read();

        if ($this->isAllowedPath($request)) {
            return $next($request);
        }

        if (($state['status'] ?? null) !== 'installed') {
            return $this->setupRequiredResponse($request);
        }

        // Local development without a license: no certificate or heartbeat to check.
        if (LocalInstallMode::enabled()) {
            return $next($request);
        }

        $accessUsable = $this->access->isUsable($state, $request);

        // An idle installation may have missed every scheduled refresh. Renew
        // unusable access before deciding whether this request needs setup.
        if (($state['validation']['status'] ?? null) !== 'disconnected'
            && ! $accessUsable) {
            $this->heartbeat->refreshIfDue($request->getHost());
            $state = $this->state->read();
            $accessUsable = $this->access->isUsable($state, $request);
        } else {
            $this->scheduleHeartbeatIfDue($state, $request);
        }

        if (($state['validation']['status'] ?? null) !== 'active') {
            return $this->setupRequiredResponse($request);
        }

        if (! $this->isAdminApiRequest($request) && $this->access->hasCurrentTrust($state)) {
            return $accessUsable
                ? $next($request)
                : $this->setupRequiredResponse($request);
        }

        try {
            $payload = $this->verifier->verify(
                (string) ($state['certificate'] ?? ''),
                (string) ($state['signature'] ?? ''),
                $request->getHost(),
                (string) ($state['installation_id'] ?? ''),
                true,
            );
            $snapshot = $this->access->snapshot(
                $payload,
                (string) ($state['certificate'] ?? ''),
                (string) ($state['signature'] ?? ''),
                $request->getHost(),
            );

            if ((array) ($state['validation'] ?? []) !== $snapshot) {
                $this->state->merge(['validation' => $snapshot]);
            }

            return $next($request);
        } catch (Throwable) {
            $this->invalidateAccessSnapshot($state);
        }

        return $this->setupRequiredResponse($request);
    }

    private function scheduleHeartbeatIfDue(array $state, Request $request): void
    {
        if (($state['validation']['status'] ?? null) === 'disconnected'
            || trim((string) config('runtime.heartbeat_url')) === ''
            || (int) ($state['heartbeat']['next_check_at'] ?? 0) > time()) {
            return;
        }

        $domain = $request->getHost();

        app()->terminating(function () use ($domain): void {
            $this->heartbeat->refreshIfDue($domain);
        });
    }

    private function invalidateAccessSnapshot(array $state): void
    {
        if (($state['validation']['status'] ?? null) === 'invalid') {
            return;
        }

        $this->state->merge([
            'validation' => [
                'status' => 'invalid',
                'valid_until' => 0,
            ],
        ]);
    }

    private function setupRequiredResponse(Request $request): Response
    {
        if ($request->expectsJson() || $request->is('api/*')) {
            return response()->json([
                'success' => false,
                'message' => 'Application authorization is required before this endpoint can be used.',
            ], 423);
        }

        return redirect()->route('install.show', ['step' => $this->state->isInstalled() ? 'authority' : 'welcome']);
    }

    private function isAdminApiRequest(Request $request): bool
    {
        return $request->is('api/v1/admin', 'api/v1/admin/*');
    }

    private function isAllowedPath(Request $request): bool
    {
        return $request->is('install', 'install/*', 'up');
    }
}
