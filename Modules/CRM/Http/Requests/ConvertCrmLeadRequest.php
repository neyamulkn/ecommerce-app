<?php

namespace Modules\CRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ConvertCrmLeadRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'existing_customer_id' => ['nullable', 'integer', Rule::exists('customers', 'id')->whereNull('deleted_at')],
            'customer_type' => ['nullable', Rule::in(['individual', 'company'])],
            'name' => ['nullable', 'string', 'max:190'],
            'first_name' => ['nullable', 'string', 'max:190'],
            'last_name' => ['nullable', 'string', 'max:100'],
            'company_name' => ['nullable', 'string', 'max:190'],
            'contact_person' => ['nullable', 'string', 'max:190'],
            'email' => ['nullable', 'email', 'max:190'],
            'phone' => ['nullable', 'string', 'max:50'],
            'alternate_phone' => ['nullable', 'string', 'max:50'],
            'whatsapp_number' => ['nullable', 'string', 'max:50'],
            'website' => ['nullable', 'url', 'max:255'],
            'tags' => ['nullable', 'array'],
            'tags.*' => ['string', 'max:50'],
            'preferred_contact_channel' => ['nullable', 'string', 'max:80'],
            'preferred_language' => ['nullable', 'string', 'max:20'],
            'customer_group' => ['nullable', 'string', 'max:80'],
            'priority' => ['nullable', 'string', 'max:40'],
            'source' => ['nullable', 'string', 'max:80'],
            'assigned_to' => ['nullable', 'integer', 'exists:users,id'],
            'portal_enabled' => ['nullable', 'boolean'],
            'portal_email' => ['nullable', 'email', 'max:190'],
            'portal_password' => ['nullable', 'string', 'min:8', 'confirmed'],
            'portal_password_confirmation' => ['nullable', 'string', 'min:8'],
            'send_set_password_email' => ['nullable', 'boolean'],
            'country' => ['nullable', 'string', 'max:100'],
            'state' => ['nullable', 'string', 'max:100'],
            'city' => ['nullable', 'string', 'max:100'],
            'zip_code' => ['nullable', 'string', 'max:30'],
            'address' => ['nullable', 'string', 'max:500'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->sometimes('portal_email', ['required'], fn (): bool => $this->boolean('portal_enabled') && blank($this->input('email')));

        $validator->after(function ($validator): void {
            if (blank($this->input('phone')) && blank($this->route('lead')?->phone)) {
                $validator->errors()->add('phone', 'The phone field is required.');
            }

            if (! $this->boolean('portal_enabled')) {
                return;
            }

            $sendSetupEmail = $this->boolean('send_set_password_email', true);

            if (! $sendSetupEmail && blank($this->input('portal_password'))) {
                $validator->errors()->add(
                    'portal_password',
                    'The admin password field is required when set password email is not sent.'
                );
            }
        });
    }
}
