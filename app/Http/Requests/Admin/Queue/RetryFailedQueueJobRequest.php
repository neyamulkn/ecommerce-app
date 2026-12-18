<?php

namespace App\Http\Requests\Admin\Queue;

use App\Services\Queue\QueueSettingsService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RetryFailedQueueJobRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isSuperAdmin() === true;
    }

    public function rules(): array
    {
        return [
            'connection' => ['nullable', Rule::in(array_diff(QueueSettingsService::CONNECTIONS, ['sync']))],
            'queue' => ['nullable', 'string', 'max:120', 'regex:/^[A-Za-z0-9_.:-]+$/'],
        ];
    }
}
