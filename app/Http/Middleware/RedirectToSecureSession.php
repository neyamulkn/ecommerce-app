<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * When session cookies are https-only (APP_URL is https), a page opened over http can never
 * keep a session: the browser drops the cookies and every login fails with "CSRF token
 * mismatch". Page loads are sent to the https address instead, as the installer already does.
 */
class RedirectToSecureSession
{
    public function handle(Request $request, Closure $next): Response
    {
        if (config('session.secure')
            && ! $request->isSecure()
            // Behind a TLS proxy that is not set as trusted, the visitor is still on https.
            && strtolower((string) $request->header('X-Forwarded-Proto')) !== 'https'
            && in_array($request->getMethod(), ['GET', 'HEAD'], true)) {
            return redirect()->secure($request->getRequestUri(), 301);
        }

        return $next($request);
    }
}
