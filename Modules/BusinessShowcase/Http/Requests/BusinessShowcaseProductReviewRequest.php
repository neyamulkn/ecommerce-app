<?php

namespace Modules\BusinessShowcase\Http\Requests;

use Closure;
use Illuminate\Foundation\Http\FormRequest;

class BusinessShowcaseProductReviewRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'reviewer_name' => [
                'bail',
                'required',
                'string',
                'min:2',
                'max:120',
                "regex:/^[\pL\pM][\pL\pM .'-]*$/u",
                $this->plainTextRule(),
            ],
            'reviewer_email' => ['required', 'email:rfc', 'max:180'],
            'rating' => ['required', 'integer', 'between:1,5'],
            'review' => ['bail', 'required', 'string', 'min:10', 'max:3000', $this->plainTextRule()],
            'website' => ['nullable', 'string', 'max:0'],
        ];
    }

    public function messages(): array
    {
        return [
            'reviewer_name.regex' => 'Please enter a valid name using letters, spaces, apostrophes, periods, or hyphens only.',
            'website.max' => 'The review could not be submitted.',
        ];
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'reviewer_name' => trim((string) $this->input('reviewer_name', '')),
            'reviewer_email' => mb_strtolower(trim((string) $this->input('reviewer_email', ''))),
            'review' => trim(str_replace(["\r\n", "\r"], "\n", (string) $this->input('review', ''))),
        ]);
    }

    private function plainTextRule(): Closure
    {
        return static function (string $attribute, mixed $value, Closure $fail): void {
            if (! is_string($value)) {
                return;
            }

            $containsMarkup = preg_match('/[<>]/u', $value) === 1 || strip_tags($value) !== $value;
            $containsControlCharacters = preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', $value) === 1;

            if ($containsMarkup || $containsControlCharacters) {
                $fail('The :attribute must contain plain text only. HTML or script content is not allowed.');
            }
        };
    }
}
