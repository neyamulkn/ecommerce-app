<?php

namespace App\Http\Requests\Admin\ShortLinks;

use Illuminate\Foundation\Http\FormRequest;

class UpdateShortLinkStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return ['is_active' => ['required', 'boolean']];
    }
}
