<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class PublicBlogCommentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $user = $this->user('sanctum') ?? $this->user();

        if ($user) {
            $this->merge(['name' => $user->name, 'email' => $user->email]);
        }
    }

    public function rules(): array
    {
        return ['parent_id' => ['nullable', 'integer', 'exists:blog_comments,id'], 'name' => ['required_without:user_id', 'string', 'max:100'], 'email' => ['required_without:user_id', 'email:rfc', 'max:255'], 'content' => ['required', 'string', 'min:2', 'max:5000'], 'website' => ['nullable', 'max:0']];
    }
}
