<?php

namespace Addons\DocumentIntelligence\Services\Providers;

use Symfony\Component\Process\ExecutableFinder;
use Throwable;

/**
 * Finds the Tesseract binary so the same OCR settings work on every server (Windows locally, Linux live).
 *
 * Order: a full path saved in OCR Settings, then TESSERACT_PATH from .env, each only when that file exists on this
 * server; then the system PATH and the usual install folders. So a Windows path saved locally never breaks the
 * Linux live server: it is skipped there and Tesseract is found automatically. When nothing is found the manual
 * value is returned, so the error says what was tried.
 */
class TesseractLocator
{
    private const COMMON_PATHS = [
        '/usr/bin/tesseract',
        '/usr/local/bin/tesseract',
        '/opt/homebrew/bin/tesseract',
        '/snap/bin/tesseract',
        'C:\Program Files\Tesseract-OCR\tesseract.exe',
        'C:\Program Files (x86)\Tesseract-OCR\tesseract.exe',
    ];

    /** @var array<string, string|null> */
    private array $found = [];

    /** The binary to run, or the manual value (or "tesseract") when none could be found. */
    public function path(?string $manual = null): string
    {
        return $this->find($manual) ?? (trim((string) $manual) ?: 'tesseract');
    }

    /** The binary that exists on this server, or null. */
    public function find(?string $manual = null): ?string
    {
        $manual = trim((string) $manual);

        return $this->found[$manual] ??= $this->search($manual);
    }

    private function search(string $manual): ?string
    {
        $candidates = [
            $manual,
            trim((string) config('document-intelligence.tesseract_path')),
            (new ExecutableFinder)->find('tesseract'),
            ...self::COMMON_PATHS,
        ];

        foreach ($candidates as $candidate) {
            $path = $this->usable((string) $candidate);

            if ($path) {
                return $path;
            }
        }

        return null;
    }

    /** An existing executable file, or a bare command name ("tesseract") that is on the PATH. */
    private function usable(string $candidate): ?string
    {
        if ($candidate === '') {
            return null;
        }

        try {
            if (! str_contains($candidate, '/') && ! str_contains($candidate, '\\')) {
                return (new ExecutableFinder)->find($candidate);
            }

            return is_file($candidate) && is_executable($candidate) ? $candidate : null;
        } catch (Throwable) {
            // open_basedir or permissions: treat as not found.
            return null;
        }
    }
}
