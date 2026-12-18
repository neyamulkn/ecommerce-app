<?php

namespace App\Http\Controllers;

use App\Services\ShortLinks\ShortLinkService;
use Illuminate\Http\RedirectResponse;

class PublicShortLinkController extends Controller
{
    public function __invoke(string $token, ShortLinkService $shortLinks): RedirectResponse
    {
        return redirect()->away($shortLinks->follow($token));
    }
}
