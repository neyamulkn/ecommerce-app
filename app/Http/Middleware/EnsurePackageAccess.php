<?php

namespace App\Http\Middleware;

use App\Services\Packages\PackageStatusService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsurePackageAccess
{
    public function __construct(private readonly PackageStatusService $packages) {}

    public function handle(Request $request, Closure $next, string $slug): Response
    {
        if ($this->packages->isRuntimeAllowed($slug)) {
            return $next($request);
        }

        if ($request->expectsJson() || $request->is('api/*')) {
            return response()->json([
                'success' => false,
                'message' => 'This package is disabled, expired, or not assigned to this installation.',
            ], 403);
        }

        abort(403, 'This package is disabled, expired, or not assigned to this installation.');
    }
}
