<?php

namespace Modules\Conversations\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ChannelProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'profile' => ['required', 'array'],
            // Meta caps the greeting at 160 characters.
            'profile.greeting' => ['nullable', 'string', 'max:160'],
            'profile.get_started_payload' => ['nullable', 'string', 'max:1000'],

            // Up to four ice breakers, each question at most 80 characters.
            'profile.ice_breakers' => ['nullable', 'array', 'max:4'],
            'profile.ice_breakers.*.question' => ['required', 'string', 'max:80'],
            'profile.ice_breakers.*.payload' => ['nullable', 'string', 'max:1000'],

            // Up to three top-level persistent menu items, titles at most 30.
            'profile.persistent_menu' => ['nullable', 'array', 'max:3'],
            'profile.persistent_menu.*.title' => ['required', 'string', 'max:30'],
            'profile.persistent_menu.*.url' => ['nullable', 'url', 'max:1000'],
            'profile.persistent_menu.*.payload' => ['nullable', 'string', 'max:1000'],
        ];
    }

    public function messages(): array
    {
        return [
            'profile.ice_breakers.max' => 'Meta allows at most four ice breakers.',
            'profile.persistent_menu.max' => 'Meta allows at most three top-level menu items.',
            'profile.greeting.max' => 'The greeting cannot be longer than 160 characters.',
        ];
    }
}
