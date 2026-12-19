<?php

namespace App\Services\Addons;

use App\Models\InstalledPackage;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Crypt;

/** Account keys of an add-on, encrypted in the add-on's own record. Bind the child class as `scoped`. */
abstract class EncryptedAddonSettings
{
    /** @var array<string, string>|null */
    private ?array $values = null;

    abstract protected function slug(): string;

    abstract public function complete(): bool;

    public function clear(): void
    {
        $this->save([]);
    }

    protected function value(string $key): string
    {
        $this->values ??= collect($this->package(false)?->settings ?? [])
            ->map(function (mixed $value): string {
                try {
                    return Crypt::decryptString((string) $value);
                } catch (DecryptException) {
                    // Saved with another APP_KEY: the keys have to be typed again.
                    return '';
                }
            })->all();

        return $this->values[$key] ?? '';
    }

    /** @param  array<string, string>  $values */
    protected function save(array $values): void
    {
        $this->package()->update(['settings' => array_map(Crypt::encryptString(...), $values)]);
        $this->values = $values;
    }

    private function package(bool $required = true): ?InstalledPackage
    {
        $query = InstalledPackage::query()->addons()->where('slug', $this->slug());

        return $required ? $query->firstOrFail() : $query->first();
    }
}
