<?php

namespace Addons\SteadfastCourier\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SaveSteadfastKeysRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'api_key' => ['required', 'string', 'max:255'],
            'secret_key' => ['required', 'string', 'max:255'],
        ];
    }
}
