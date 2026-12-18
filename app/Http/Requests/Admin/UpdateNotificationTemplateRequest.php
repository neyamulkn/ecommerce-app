<?php

namespace App\Http\Requests\Admin;

use App\Services\NotificationTemplateService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateNotificationTemplateRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'body' => app(NotificationTemplateService::class)->sanitizeBody($this->input('body')),
        ]);
    }

    public function rules(): array
    {
        return [
            'subject' => ['required', 'string', 'max:255'],
            'body' => ['required', 'string', 'max:100000'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            $template = $this->route('notificationTemplate');
            $allowed = collect($template?->variables ?? [])->map(fn ($name) => (string) $name);

            foreach (['subject', 'body'] as $field) {
                preg_match_all('/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/', (string) $this->input($field), $matches);
                $unknown = collect($matches[1] ?? [])
                    ->map(fn (string $name): string => str($name)->snake()->toString())
                    ->reject(fn (string $name): bool => $allowed->contains($name))
                    ->unique()
                    ->values();

                if ($unknown->isNotEmpty()) {
                    $validator->errors()->add($field, 'Unknown variable: '.$unknown->map(fn ($name) => '{{'.$name.'}}')->join(', '));
                }
            }
        }];
    }
}
