<?php

namespace App\Http\Requests\Admin\ShortLinks;

use Illuminate\Foundation\Http\FormRequest;

class StoreShortLinkRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'title' => ['nullable', 'string', 'max:150'],
            'destination_url' => ['required', 'url:http,https', 'max:4000'],
            'expires_at' => ['nullable', 'date_format:Y-m-d\TH:i'],
        ];
    }
}
