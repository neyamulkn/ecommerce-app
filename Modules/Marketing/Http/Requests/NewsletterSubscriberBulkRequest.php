<?php

namespace Modules\Marketing\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class NewsletterSubscriberBulkRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['action' => $this->route('bulk_action')]);
    }

    public function rules(): array
    {
        return [
            'action' => ['required', 'in:unsubscribe,delete'],
            'ids' => ['required', 'array', 'min:1', 'max:1000'],
            'ids.*' => ['required', 'integer', 'distinct', 'min:1', 'exists:newsletter_subscribers,id'],
        ];
    }
}
