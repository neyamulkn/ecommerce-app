<?php

namespace App\Services\Media;

use Illuminate\Support\Facades\File;
use Intervention\Image\Drivers\Gd\Driver as GdDriver;
use Intervention\Image\Drivers\Imagick\Driver as ImagickDriver;
use Intervention\Image\ImageManager;
use Throwable;

/**
 * Lighter copies of the site's public images, at the sizes pages actually show them. The original is never touched.
 * A copy is made the first time it is asked for and saved under public/image-cache, so from then on the web server
 * sends it as a plain file and PHP is not involved. Keep WIDTHS and the folders in step with resources/js/shared/responsiveImage.js.
 */
class ImageVariantService
{
    public const WIDTHS = [320, 640, 960, 1280, 1920];

    public const SOURCE_PATTERN = '(storage|upload|themes|assets/images)/(?!.*\.\.).+\.(jpe?g|png|webp)';

    private const QUALITY = 78;

    /** Screen-wide photos (banners, galleries) show compression, and so does a photo that is not being made smaller. */
    private const WIDE_QUALITY = 90;

    private const WIDE_FROM = 1280;

    /** Larger photos would need more memory than a page request should use; they keep being served as they are. */
    private const MAX_SOURCE_PIXELS = 40_000_000;

    /** The WebP copy, or null when this image cannot be made smaller and the original should be used. */
    public function make(int $width, string $source): ?string
    {
        $sourcePath = public_path($source);

        if (! in_array($width, self::WIDTHS, true) || ! preg_match('#^'.self::SOURCE_PATTERN.'$#i', $source) || ! is_file($sourcePath)) {
            return null;
        }

        try {
            $size = getimagesize($sourcePath);
            if (! $size || $size[0] * $size[1] > self::MAX_SOURCE_PIXELS) {
                return null;
            }

            $manager = extension_loaded('imagick') ? new ImageManager(new ImagickDriver) : new ImageManager(new GdDriver);
            $quality = $width >= self::WIDE_FROM || $size[0] <= $width ? self::WIDE_QUALITY : self::QUALITY;
            $copy = (string) $manager->read($sourcePath)->scaleDown(width: $width)->toWebp($quality);
        } catch (Throwable $exception) {
            report($exception);

            return null;
        }

        $this->save(public_path("image-cache/{$width}/{$source}.webp"), $copy);

        return $copy;
    }

    /** A read-only server still gets the copy for this request; it is simply made again next time. */
    private function save(string $target, string $copy): void
    {
        try {
            File::ensureDirectoryExists(dirname($target));
            $temporary = $target.'.'.uniqid('', true).'.tmp';
            File::put($temporary, $copy);
            File::move($temporary, $target);
        } catch (Throwable $exception) {
            report($exception);
        }
    }
}
