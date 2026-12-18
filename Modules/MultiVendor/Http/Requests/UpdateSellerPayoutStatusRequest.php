<?php

namespace Modules\MultiVendor\Http\Requests;

use App\Support\PaymentMethodDetails;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateSellerPayoutStatusRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'status' => ['required', Rule::in(['approved', 'processing', 'paid', 'rejected'])],
            'payment_method' => [Rule::requiredIf($this->input('status') === 'paid'), 'nullable', 'string', PaymentMethodDetails::allowedRule('pay')],
            'payment_reference' => ['nullable', 'string', 'max:120'],
            'payment_details' => ['nullable', 'array'],
            'payment_details.*' => ['nullable', 'string', 'max:500'],
            'note' => [Rule::requiredIf($this->input('status') === 'rejected'), 'nullable', 'string', 'max:1000'],
        ];
    }

    protected function prepareForValidation(): void
    {
        if ($this->input('status') !== 'paid') {
            return;
        }

        $details = $this->input('payment_details', []);
        $this->merge([
            'payment_reference' => PaymentMethodDetails::reference(
                $this->input('payment_method'),
                $this->input('payment_reference'),
                is_array($details) ? $details : [],
            ),
        ]);
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            if ($this->input('status') !== 'paid' || $validator->errors()->has('payment_method')) {
                return;
            }

            $details = $this->input('payment_details', []);
            foreach (PaymentMethodDetails::validationErrors(
                $this->input('payment_method'),
                $this->input('payment_reference'),
                is_array($details) ? $details : [],
            ) as $key => $message) {
                $validator->errors()->add(
                    $key === 'reference_no' ? 'payment_reference' : "payment_details.{$key}",
                    $message,
                );
            }
        });
    }
}
