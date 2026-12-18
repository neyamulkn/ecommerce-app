<?php

namespace App\Support\Runtime;

use Illuminate\Support\Str;
use RuntimeException;

class RuntimeState
{
    public function read(): array
    {
        $path = $this->path();

        if (! is_file($path)) {
            return [];
        }

        $state = json_decode((string) file_get_contents($path), true);

        return is_array($state) ? $state : [];
    }

    public function initialize(): array
    {
        $state = $this->read();

        if (! empty($state['installation_id'])) {
            return $state;
        }

        return $this->replace([
            'status' => 'pending',
            'installation_id' => (string) Str::uuid(),
            'created_at' => now()->toIso8601String(),
        ]);
    }

    public function merge(array $values): array
    {
        $state = $this->initialize();

        // License collections and catalog responses are snapshots, not patches.
        foreach (['entitlements', 'packages', 'installed_packages', 'skipped_packages', 'package_catalog'] as $key) {
            if (array_key_exists($key, $values)) {
                $state[$key] = $values[$key];
                unset($values[$key]);
            }
        }

        return $this->replace(array_replace_recursive($state, $values));
    }

    public function isInstalled(): bool
    {
        return ($this->read()['status'] ?? null) === 'installed';
    }

    public function isActivated(): bool
    {
        $state = $this->read();

        return ! empty($state['certificate'])
            && ! empty($state['signature'])
            && in_array($state['status'] ?? null, ['activated', 'configured', 'installed'], true);
    }

    public function disconnectLicense(): void
    {
        $state = $this->read();

        if (($state['status'] ?? null) !== 'installed') {
            throw new RuntimeException('This site is not installed yet.');
        }

        unset(
            $state['certificate'],
            $state['signature'],
            $state['entitlements'],
            $state['packages'],
            $state['package_catalog'],
            $state['access_code_hint'],
        );

        $state['validation'] = ['status' => 'disconnected', 'valid_until' => 0];
        $state['heartbeat'] = array_replace((array) ($state['heartbeat'] ?? []), [
            'last_result' => 'disconnected',
        ]);

        $this->replace($state);
    }

    public function path(): string
    {
        return (string) config('runtime.state_path', storage_path('app/.runtime/state.json'));
    }

    private function replace(array $state): array
    {
        $path = $this->path();
        $directory = dirname($path);

        if (! is_dir($directory) && ! mkdir($directory, 0775, true) && ! is_dir($directory)) {
            throw new RuntimeException('The installation state directory could not be created.');
        }

        if (! is_writable($directory)) {
            throw new RuntimeException('The installation state directory is not writable.');
        }

        $encoded = json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);

        if (file_put_contents($path, $encoded.PHP_EOL, LOCK_EX) === false) {
            throw new RuntimeException('The installation state could not be written.');
        }

        return $state;
    }
}
