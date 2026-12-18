<?php

namespace Addons\EcommerceB2BWholesale\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SubmitB2BWholesaleApplicationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->user_type === 'customer';
    }

    public function rules(): array
    {
        return [
            'company_name' => ['required', 'string', 'max:255'],
            'business_type' => ['required', Rule::in(['retailer', 'dealer', 'distributor', 'wholesaler', 'manufacturer', 'other'])],
            'company_registration_no' => ['nullable', 'string', 'max:120'],
            'trade_license_no' => ['nullable', 'string', 'max:120'],
            'tax_no' => ['nullable', 'string', 'max:120'],
            'website' => ['nullable', 'url:http,https', 'max:255'],
            'country_id' => ['nullable', 'integer'],
            'country' => ['required', 'string', 'max:120'],
            'state' => ['nullable', 'string', 'max:120'],
            'city' => ['required', 'string', 'max:120'],
            'address' => ['required', 'string', 'max:1000'],
            'expected_monthly_purchase' => ['nullable', 'numeric', 'min:0', 'max:999999999999.99'],
            'business_details' => ['required', 'string', 'max:3000'],
            'requested_group_id' => ['nullable', 'integer', Rule::exists('b2b_customer_groups', 'id')->where('status', 'active')],
            'documents' => ['nullable', 'array', 'max:5'],
            'documents.*' => ['file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
            'document_types' => ['nullable', 'array'],
            'document_types.*' => ['string', Rule::in(['trade_license', 'tax_certificate', 'company_registration', 'identity_document', 'business_document'])],
        ];
    }
}
