<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureUserType
{
    public function handle(Request $request, Closure $next, string $type): Response
    {
        abort_unless($request->user()?->user_type === $type, 403, 'This account cannot access this area.');

        return $next($request);
    }
}
