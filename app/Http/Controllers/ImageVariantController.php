<?php

namespace App\Http\Controllers;

use App\Services\Media\ImageVariantService;
use Symfony\Component\HttpFoundation\Response;

/** Only reached the first time a copy is asked for; after that the saved file is served without PHP. */
class ImageVariantController extends Controller
{
    public function __invoke(int $width, string $source, ImageVariantService $variants): Response
    {
        $copy = $variants->make($width, $source);

        if ($copy === null) {
            abort_unless(is_file(public_path($source)), 404);

            return redirect('/'.$source);
        }

        return response($copy, 200, ['Content-Type' => 'image/webp', 'Cache-Control' => 'public, max-age=604800']);
    }
}
