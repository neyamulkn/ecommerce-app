<?php

namespace App\Models\Concerns;

use App\Models\Relations\OptionalMorphTo;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/**
 * Core models point to module records (orders, invoices, reviews, media...).
 * When that module is not installed, morphTo() resolves to null instead of failing.
 */
trait HasOptionalMorphTo
{
    protected function morphInstanceTo($target, $name, $type, $id, $ownerKey)
    {
        if (OptionalMorphTo::targetExists($target)) {
            return parent::morphInstanceTo($target, $name, $type, $id, $ownerKey);
        }

        return $this->morphEagerTo($name, $type, $id, $ownerKey);
    }

    protected function newMorphTo(Builder $query, Model $parent, $foreignKey, $ownerKey, $type, $relation)
    {
        return new OptionalMorphTo($query, $parent, $foreignKey, $ownerKey, $type, $relation);
    }
}
