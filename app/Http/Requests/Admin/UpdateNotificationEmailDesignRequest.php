<?php

namespace App\Http\Requests\Admin;

use App\Services\NotificationTemplateService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateNotificationEmailDesignRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $templates = app(NotificationTemplateService::class);

        $this->merge([
            'header' => $templates->sanitizeBody($this->input('header')),
            'footer' => $templates->sanitizeBody($this->input('footer')),
        ]);
    }

    public function rules(): array
    {
        return [
            'header' => ['nullable', 'string', 'max:30000'],
            'footer' => ['nullable', 'string', 'max:30000'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            $allowed = collect(app(NotificationTemplateService::class)->design()['variables']);

            foreach (['header', 'footer'] as $field) {
                preg_match_all('/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/', (string) $this->input($field), $matches);
                $unknown = collect($matches[1] ?? [])->reject(fn (string $name): bool => $allowed->contains($name))->unique();

                if ($unknown->isNotEmpty()) {
                    $validator->errors()->add($field, 'Unknown variable: '.$unknown->map(fn ($name) => '{{'.$name.'}}')->join(', '));
                }
            }
        }];
    }
}
