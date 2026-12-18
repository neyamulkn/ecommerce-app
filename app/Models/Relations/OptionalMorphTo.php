<?php

namespace App\Models\Relations;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphTo;

/**
 * A MorphTo whose target class may be missing, for example a record that points
 * to a module which is not installed. Such a target resolves to null.
 */
class OptionalMorphTo extends MorphTo
{
    public function getResults()
    {
        $type = $this->parent->getAttribute($this->morphType);

        if (filled($type) && ! static::targetExists($type)) {
            return null;
        }

        return parent::getResults();
    }

    public static function targetExists(string $type): bool
    {
        return class_exists(Model::getActualClassNameForMorph($type));
    }

    protected function getResultsByType($type)
    {
        return static::targetExists($type)
            ? parent::getResultsByType($type)
            : $this->related->newCollection();
    }
}
