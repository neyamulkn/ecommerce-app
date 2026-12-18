<?php

namespace Modules\Conversations\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class MetaConnectDiscoverRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'max:2048'],
            'waba_ids' => ['sometimes', 'array', 'max:20'],
            'waba_ids.*' => ['string', 'regex:/^[0-9]+$/'],
        ];
    }
}
