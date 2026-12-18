<?php

namespace App\Http\Requests\Admin;

use App\Models\Location;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class LocationRequest extends FormRequest
{
    public function authorize(): bool
    {
        $permission = $this->route('location') ? 'locations-edit' : 'locations-add';
        $user = $this->user();

        if (! $user) {
            return false;
        }

        if ($user->hasPermission($permission)) {
            return true;
        }

        $moduleSlug = str_replace('_', '-', trim((string) $this->query('module')));

        return $moduleSlug !== '' && $user->hasPermission("{$moduleSlug}-{$permission}");
    }

    public function rules(): array
    {
        $location = $this->route('location');
        $locationId = $location instanceof Location ? $location->id : (is_numeric($location) ? (int) $location : null);

        return [
            'parent_id' => [
                Rule::requiredIf(fn (): bool => $this->input('type') !== Location::TYPE_COUNTRY),
                Rule::prohibitedIf(fn (): bool => $this->input('type') === Location::TYPE_COUNTRY),
                'nullable',
                'integer',
                'exists:locations,id',
                Rule::notIn(array_filter([$locationId])),
            ],
            'type' => ['required', 'string', Rule::in(Location::TYPES)],
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['nullable', 'string', 'max:255', Rule::unique('locations', 'slug')->ignore($locationId)],
            'country_code' => ['nullable', 'string', 'max:10'],
            'postal_code' => ['nullable', 'string', 'max:30'],
            'timezone' => ['nullable', 'string', 'max:80'],
            'currency_code' => ['nullable', 'string', 'max:10'],
            'phone_code' => ['nullable', 'string', 'max:20'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'image' => ['nullable', 'string', 'max:2048'],
            'banner_image' => ['nullable', 'string', 'max:2048'],
            'is_featured' => ['boolean'],
            'supported_modules' => ['nullable', 'array'],
            'supported_modules.*' => ['string', 'max:100'],
            'description' => ['nullable', 'string'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'status' => ['boolean'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $parentId = $this->integer('parent_id');
            $type = $this->string('type')->toString();

            if (! $parentId || $validator->errors()->has('parent_id')) {
                return;
            }

            $parentType = Location::query()->whereKey($parentId)->value('type');
            $allowedParentTypes = [
                Location::TYPE_STATE    => [Location::TYPE_COUNTRY],
                Location::TYPE_DISTRICT => [Location::TYPE_STATE],
                Location::TYPE_CITY     => [Location::TYPE_STATE, Location::TYPE_DISTRICT],
                Location::TYPE_AREA     => [Location::TYPE_CITY],
            ];

            if (! in_array($parentType, $allowedParentTypes[$type] ?? [], true)) {
                $validator->errors()->add('parent_id', 'The selected parent is not valid for this location type.');
            }
        });
    }
}
