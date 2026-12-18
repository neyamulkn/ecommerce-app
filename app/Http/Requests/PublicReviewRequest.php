<?php

namespace App\Http\Requests;

use App\Rules\PersonName;
use App\Rules\PlainText;
use Illuminate\Foundation\Http\FormRequest;

class PublicReviewRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120', new PersonName],
            'email' => ['required', 'email', 'max:190'],
            'title' => ['nullable', 'string', 'max:160', new PlainText],
            'rating' => ['required', 'integer', 'between:1,5'],
            'comment' => ['required', 'string', 'min:5', 'max:3000', new PlainText(true)],
            'breakdown' => ['nullable', 'array'],
            'breakdown.*' => ['integer', 'between:1,5'],
            'images' => ['nullable', 'array', 'max:5'],
            'images.*' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'extensions:jpg,jpeg,png,webp', 'max:4096', 'dimensions:max_width=6000,max_height=6000'],
        ];
    }
}
