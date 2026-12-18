<?php

namespace Addons\EcommerceB2BWholesale\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ReviewB2BWholesaleApplicationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'status' => ['required', Rule::in(['in_review', 'information_required', 'approved', 'rejected'])],
            'customer_group_id' => [Rule::requiredIf($this->input('status') === 'approved'), 'nullable', 'integer', Rule::exists('b2b_customer_groups', 'id')->where('status', 'active')],
            'review_note' => [Rule::requiredIf(in_array($this->input('status'), ['information_required', 'rejected'], true)), 'nullable', 'string', 'max:2000'],
        ];
    }
}
