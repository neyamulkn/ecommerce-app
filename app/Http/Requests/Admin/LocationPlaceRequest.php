<?php

namespace App\Http\Requests\Admin;

use App\Models\Location;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

/** Searching for and saving a real-world place as a location; same permission as adding a location. */
class LocationPlaceRequest extends LocationRequest
{
    public function rules(): array
    {
        if ($this->isMethod('get')) {
            return [
                'search' => ['required', 'string', 'min:3', 'max:255'],
            ];
        }

        return [
            'name' => ['required', 'string', 'max:255'],
            'type' => ['required', Rule::in([Location::TYPE_CITY, Location::TYPE_AREA])],
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'country_code' => ['nullable', 'string', 'size:2'],
        ];
    }

    public function withValidator(Validator $validator): void {}
}
