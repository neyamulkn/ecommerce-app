<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class BlogSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'comments_enabled' => ['required', 'boolean'], 'moderate_comments' => ['required', 'boolean'], 'allow_guest_comments' => ['required', 'boolean'],
            'rss_enabled' => ['required', 'boolean'], 'show_author' => ['required', 'boolean'], 'show_reading_time' => ['required', 'boolean'],
        ];
    }
}
