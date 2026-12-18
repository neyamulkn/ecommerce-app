<?php

namespace App\Http\Requests\Admin\Cache;

use App\Services\CacheManagementService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ResetCacheDomainRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isSuperAdmin() === true;
    }

    public function rules(): array
    {
        return [
            'domain' => ['required', 'string', Rule::in(CacheManagementService::supportedDomains())],
        ];
    }
}
