<?php

namespace App\Casts;

use App\Support\TimezoneDateTime;
use Carbon\CarbonImmutable;
use DateTimeInterface;
use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Database\Eloquent\Model;

class UtcDateTime implements CastsAttributes
{
    public function get(Model $model, string $key, mixed $value, array $attributes): ?CarbonImmutable
    {
        return blank($value) ? null : CarbonImmutable::parse($value, 'UTC');
    }

    public function set(Model $model, string $key, mixed $value, array $attributes): ?string
    {
        if (blank($value)) {
            return null;
        }

        if (! is_string($value) && ! $value instanceof DateTimeInterface) {
            throw new \InvalidArgumentException("{$key} must be a datetime value.");
        }

        return TimezoneDateTime::toUtc($value)->format('Y-m-d H:i:s');
    }
}
