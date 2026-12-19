<?php

namespace Modules\MultiVendor\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SaveSellerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $sellerId = $this->route('seller')?->id;
        $sameAccount = $sellerId && (int) $this->input('user_id') === (int) $this->route('seller')->user_id;
        $userExists = Rule::exists('users', 'id')->whereIn('user_type', ['admin', 'vendor']);
        if (! $sameAccount) {
            $userExists->where('status', 'active');
        }

        return [
            'user_id' => [
                'required',
                'integer',
                $userExists,
                Rule::unique('sellers', 'user_id')->ignore($sellerId),
            ],
            'display_name' => ['required', 'string', 'max:255'],
            'contact_email' => ['nullable', 'email', 'max:255'],
            'contact_phone' => ['nullable', 'string', 'max:30'],
            'accepts_cod' => ['sometimes', 'boolean'],
            'status' => ['required', Rule::in(['active', 'inactive', 'pending'])],
        ];
    }
}
