<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class ReviewReplyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return (bool) $this->user()?->hasPermission('reviews-reply');
    }

    public function rules(): array
    {
        return ['reply' => ['present', 'nullable', 'string', 'max:3000']];
    }
}
