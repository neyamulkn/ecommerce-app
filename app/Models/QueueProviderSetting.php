<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\Crypt;

class QueueProviderSetting extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'provider',
        'is_enabled',
        'settings',
        'encrypted_settings',
        'last_tested_at',
        'last_test_status',
        'last_test_message',
    ];

    protected function casts(): array
    {
        return [
            'is_enabled' => 'boolean',
            'settings' => 'array',
            'encrypted_settings' => 'array',
            'last_tested_at' => 'datetime',
        ];
    }

    public function setSecret(string $key, ?string $value): void
    {
        if ($value === null || $value === '') {
            return;
        }

        $secrets = $this->encrypted_settings ?: [];
        $secrets[$key] = Crypt::encryptString($value);
        $this->encrypted_settings = $secrets;
    }

    public function secret(string $key): ?string
    {
        $value = ($this->encrypted_settings ?: [])[$key] ?? null;

        return $value ? Crypt::decryptString($value) : null;
    }
}
