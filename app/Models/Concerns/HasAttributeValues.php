<?php

namespace App\Models\Concerns;

use App\Models\Attributable;
use Illuminate\Database\Eloquent\Relations\MorphMany;

trait HasAttributeValues
{
    public function attributeValues(): MorphMany
    {
        return $this->morphMany(Attributable::class, 'attributable');
    }

    /**
     * Sync attribute values for this model.
     *
     * Each entry in $values:
     *   [ 'attribute_id' => int, 'attribute_option_id' => int|null, 'value' => string|null ]
     *
     * For checkbox/multi_select, pass one entry per selected option.
     * For text/number/date, pass 'value'. For select/radio, pass 'attribute_option_id'.
     * For is_feature checkboxes (amenities), just pass { attribute_id } — presence is the value.
     */
    public function syncAttributeValues(array $values): void
    {
        $grouped = collect($values)->groupBy('attribute_id');

        $existingIds = $this->attributeValues()->pluck('attribute_id')->unique()->all();
        $newIds      = $grouped->keys()->map(fn ($k) => (int) $k)->all();

        $toRemove = array_diff($existingIds, $newIds);
        if ($toRemove) {
            $this->attributeValues()->whereIn('attribute_id', $toRemove)->delete();
        }

        foreach ($grouped as $attributeId => $rows) {
            $this->attributeValues()->where('attribute_id', $attributeId)->delete();

            foreach ($rows as $row) {
                $this->attributeValues()->create([
                    'attribute_id'        => $attributeId,
                    'attribute_option_id' => $row['attribute_option_id'] ?? null,
                    'value'               => $row['value'] ?? null,
                ]);
            }
        }
    }
}
