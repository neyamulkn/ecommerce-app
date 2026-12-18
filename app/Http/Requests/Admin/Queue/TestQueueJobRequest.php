<?php

namespace App\Http\Requests\Admin\Queue;

use Illuminate\Foundation\Http\FormRequest;

class TestQueueJobRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->isSuperAdmin() === true;
    }

    public function rules(): array
    {
        return [];
    }
}
