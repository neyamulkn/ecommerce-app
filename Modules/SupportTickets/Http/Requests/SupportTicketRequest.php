<?php

namespace Modules\SupportTickets\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SupportTicketRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        $clean = function (mixed $value, bool $multiline = false): mixed {
            if (! is_string($value)) {
                return $value;
            }

            $pattern = $multiline
                ? '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/u'
                : '/[\x00-\x1F\x7F]+/u';

            return trim(preg_replace($pattern, $multiline ? '' : ' ', $value) ?? $value);
        };

        $this->merge([
            'subject' => $clean($this->input('subject')),
            'description' => $clean($this->input('description'), true),
            'customer_name' => $clean($this->input('customer_name')),
            'customer_email' => $clean($this->input('customer_email')),
            'customer_phone' => $clean($this->input('customer_phone')),
            'customer_address' => $clean($this->input('customer_address'), true),
            'internal_note' => $clean($this->input('internal_note'), true),
        ]);
    }

    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'subject' => ['bail', 'required', 'string', 'min:5', 'max:255'],
            'description' => ['bail', 'required', 'string', 'min:10', 'max:10000'],
            'category_id' => ['nullable', 'integer', 'exists:support_ticket_categories,id'],
            'priority' => ['nullable', Rule::in(['low', 'medium', 'high', 'urgent'])],
            'status' => ['sometimes', Rule::in(['open', 'in_progress', 'awaiting_response', 'pending', 'resolved', 'closed'])],
            'module' => ['nullable', 'string', 'max:100', 'regex:/^[a-zA-Z0-9_-]+$/'],
            'related_type' => ['nullable', 'string', 'max:100', 'regex:/^[a-zA-Z0-9_\\-\\\\]+$/'],
            'order_ref' => ['nullable', 'string', 'max:100'],
            'customer_id' => ['nullable', 'integer', 'exists:customers,id'],
            'source' => ['nullable', Rule::in(['portal', 'email', 'whatsapp', 'phone', 'manual'])],
            'customer_name' => ['required_without:customer_id', 'nullable', 'string', 'min:2', 'max:150'],
            'customer_email' => ['nullable', 'required_without_all:customer_id,customer_phone', 'email:rfc', 'max:190'],
            'customer_phone' => ['nullable', 'required_without_all:customer_id,customer_email', 'string', 'max:30', 'regex:/^\+?[0-9()\-\s.]{6,30}$/'],
            'customer_address' => ['nullable', 'string', 'max:1000'],
            'assigned_to' => ['nullable', 'integer', 'exists:users,id'],
            'assignee_ids' => ['sometimes', 'array', 'max:10'],
            'assignee_ids.*' => ['required', 'integer', 'distinct', 'exists:users,id'],
            'due_at' => ['nullable', 'date'],
            'internal_note' => ['nullable', 'string', 'max:10000'],
        ];
    }
}
