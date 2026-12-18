<?php

namespace App\Http\Requests\Admin\Communication;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SyncCommunicationProviderTemplatesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'account_id' => [
                'required',
                'integer',
                Rule::exists('communication_accounts', 'id')
                    ->where('channel', 'whatsapp')
                    ->whereNull('deleted_at'),
            ],
        ];
    }
}
