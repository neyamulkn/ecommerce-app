<?php

namespace App\Http\Requests\Admin\Queue;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class QueueCredentialRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isSuperAdmin() === true;
    }

    public function rules(): array
    {
        return [
            'provider' => ['required', Rule::in(['database', 'redis', 'sqs', 'sync'])],
            'settings' => ['nullable', 'array'],
            'secrets' => ['nullable', 'array'],
            'secrets.*' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
