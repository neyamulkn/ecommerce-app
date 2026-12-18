<?php

namespace Modules\Conversations\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class MetaConnectRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'session' => ['required', 'string', 'size:40'],
            'whatsapp' => ['sometimes', 'array', 'max:20'],
            'whatsapp.*' => ['string', 'regex:/^[0-9]+$/'],
            'messenger' => ['sometimes', 'array', 'max:50'],
            'messenger.*' => ['string', 'regex:/^[0-9]+$/'],
            'instagram' => ['sometimes', 'array', 'max:50'],
            'instagram.*' => ['string', 'regex:/^[0-9]+$/'],
            'pin' => ['nullable', 'digits:6'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            $selected = count($this->input('whatsapp', []))
                + count($this->input('messenger', []))
                + count($this->input('instagram', []));

            if ($selected === 0) {
                $validator->errors()->add('session', 'Select at least one account to connect.');
            }
        }];
    }
}
