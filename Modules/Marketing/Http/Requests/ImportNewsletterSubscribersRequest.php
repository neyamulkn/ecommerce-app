<?php

namespace Modules\Marketing\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ImportNewsletterSubscribersRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $emails = $this->input('emails');
        if (is_array($emails)) {
            $this->merge(['emails' => array_map(fn ($email) => is_string($email) ? mb_strtolower(trim($email)) : $email, $emails)]);
        }
    }

    public function rules(): array
    {
        return [
            'emails' => ['required', 'array', 'min:1', 'max:1000'],
            'emails.*' => ['required', 'email:rfc', 'max:254'],
            'name' => ['nullable', 'string', 'max:120'],
            'confirmed_consent' => ['accepted'],
            'preview' => ['sometimes', 'boolean'],
        ];
    }
}
