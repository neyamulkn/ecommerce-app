<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class AttachRequestId
{
    public function handle(Request $request, Closure $next): Response
    {
        $headerRequestId = trim((string) $request->header('X-Request-ID'));
        $requestId = Str::isUuid($headerRequestId) ? $headerRequestId : (string) Str::uuid();
        $request->attributes->set('audit_request_id', $requestId);

        $response = $next($request);
        $response->headers->set('X-Request-ID', $requestId);

        return $response;
    }
}
