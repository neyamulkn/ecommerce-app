<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class DisconnectRuntimeLicenseRequest extends FormRequest
{
    public function rules(): array
    {
        return [
            'confirmation' => ['required', 'in:RELEASE'],
        ];
    }
}
