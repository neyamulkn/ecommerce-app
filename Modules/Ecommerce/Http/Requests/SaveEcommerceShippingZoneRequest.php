<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SaveEcommerceShippingZoneRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'base_charge' => ['required', 'numeric', 'min:0', 'max:99999999'],
            'included_weight' => ['required', 'numeric', 'min:0', 'max:9999'],
            'extra_charge' => ['required', 'numeric', 'min:0', 'max:99999999'],
            'free_over' => ['nullable', 'numeric', 'min:0', 'max:99999999'],
            'min_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'max_days' => ['nullable', 'integer', 'min:0', 'max:365', 'gte:min_days'],
            'cod_allowed' => ['sometimes', 'boolean'],
            'is_fallback' => ['required', 'boolean'],
            'is_active' => ['required', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:9999'],
            'location_ids' => ['required_if:is_fallback,false', 'array', 'max:1000'],
            'location_ids.*' => ['integer', 'distinct', 'exists:locations,id'],
        ];
    }

    public function messages(): array
    {
        return [
            'location_ids.required_if' => 'Choose at least one area, or use this zone for everywhere else.',
            'max_days.gte' => 'The latest delivery day must not be before the earliest.',
        ];
    }

    /** "gte" needs a number to compare with; without an earliest day any latest day is fine. */
    protected function prepareForValidation(): void
    {
        if (filled($this->input('max_days')) && blank($this->input('min_days'))) {
            $this->merge(['min_days' => 0]);
        }
    }
}
