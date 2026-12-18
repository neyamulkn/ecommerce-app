<?php

namespace App\Services\Theme;

use Illuminate\Support\Facades\File;
use JsonException;
use RuntimeException;

/**
 * The folder layout of a theme's demo content. One file per page and per template keeps git diffs small
 * and lets a single page be exported or imported without touching the rest.
 *
 *   demo/menus.json                  list of menus
 *   demo/pages/<slug>.json           one page with its layouts and translations
 *   demo/templates/<context>.<locale>.json   one details/layout template
 */
final class ThemeDemoStore
{
    public const DIRECTORY = 'demo';

    public static function directory(string $themePath): string
    {
        return $themePath.DIRECTORY_SEPARATOR.self::DIRECTORY;
    }

    public static function exists(string $themePath): bool
    {
        $directory = self::directory($themePath);

        return File::isFile($directory.DIRECTORY_SEPARATOR.'menus.json')
            || self::files($directory.DIRECTORY_SEPARATOR.'pages') !== []
            || self::files($directory.DIRECTORY_SEPARATOR.'templates') !== [];
    }

    /** @return array{menus: list<array<string, mixed>>, pages: list<array<string, mixed>>, templates: list<array<string, mixed>>} */
    public static function read(string $themePath): array
    {
        $directory = self::directory($themePath);
        $menus = $directory.DIRECTORY_SEPARATOR.'menus.json';

        return [
            'menus' => File::isFile($menus) ? self::decode($menus) : [],
            'pages' => array_map(self::decode(...), self::files($directory.DIRECTORY_SEPARATOR.'pages')),
            'templates' => array_map(self::decode(...), self::files($directory.DIRECTORY_SEPARATOR.'templates')),
        ];
    }

    /** @param list<array<string, mixed>> $menus */
    public static function writeMenus(string $themePath, array $menus): void
    {
        self::write(self::directory($themePath).DIRECTORY_SEPARATOR.'menus.json', $menus);
    }

    /**
     * @param  list<array<string, mixed>>  $pages
     * @param  bool  $prune  remove page files that are no longer part of the set (a full export)
     */
    public static function writePages(string $themePath, array $pages, bool $prune): void
    {
        $directory = self::directory($themePath).DIRECTORY_SEPARATOR.'pages';

        self::writeSet($directory, collect($pages)->mapWithKeys(
            fn (array $page): array => [self::fileName($page['slug']) => $page]
        )->all(), $prune);
    }

    /**
     * @param  list<array<string, mixed>>  $templates
     * @param  bool  $prune  remove template files that are no longer part of the set
     */
    public static function writeTemplates(string $themePath, array $templates, bool $prune): void
    {
        $directory = self::directory($themePath).DIRECTORY_SEPARATOR.'templates';

        self::writeSet($directory, collect($templates)->mapWithKeys(
            fn (array $template): array => [self::fileName($template['context'].'.'.$template['locale']) => $template]
        )->all(), $prune);
    }

    /** @param array<string, array<string, mixed>> $files file name (without extension) => content */
    private static function writeSet(string $directory, array $files, bool $prune): void
    {
        if ($prune && File::isDirectory($directory)) {
            foreach (self::files($directory) as $existing) {
                if (! array_key_exists(basename($existing, '.json'), $files)) {
                    File::delete($existing);
                }
            }
        }

        foreach ($files as $name => $content) {
            self::write($directory.DIRECTORY_SEPARATOR.$name.'.json', $content);
        }
    }

    /** @return list<string> absolute paths of the .json files in a folder, sorted by name */
    private static function files(string $directory): array
    {
        if (! File::isDirectory($directory)) {
            return [];
        }

        return collect(File::files($directory))
            ->filter(fn (\SplFileInfo $file): bool => strtolower($file->getExtension()) === 'json')
            ->map(fn (\SplFileInfo $file): string => $file->getPathname())
            ->sort()
            ->values()
            ->all();
    }

    private static function fileName(string $name): string
    {
        return trim((string) preg_replace('/[^A-Za-z0-9._-]+/', '-', $name), '.-') ?: 'untitled';
    }

    private static function write(string $path, array $content): void
    {
        File::ensureDirectoryExists(dirname($path));
        File::put($path, json_encode(
            $content,
            JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR
        )."\n");
    }

    /** @return array<mixed> */
    private static function decode(string $path): array
    {
        try {
            return (array) json_decode(File::get($path), true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $exception) {
            throw new RuntimeException('Invalid demo file '.basename($path).': '.$exception->getMessage(), 0, $exception);
        }
    }
}
