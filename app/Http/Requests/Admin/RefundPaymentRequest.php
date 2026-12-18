<?php

namespace App\Http\Requests\Admin;

use App\Support\PaymentMethodDetails;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RefundPaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'amount' => ['required', 'numeric', 'min:0.01', 'max:99999999.99'],
            'refund_destination' => ['required', Rule::in(['original_payment', 'store_credit', 'manual'])],
            'method' => ['required_unless:refund_destination,store_credit', 'nullable', 'string', function (string $attribute, mixed $value, $fail): void {
                if ($this->input('refund_destination') !== 'store_credit' && ! PaymentMethodDetails::supports((string) $value, ['refund'])) {
                    $fail('Select an active payment method available for this transaction.');
                }
            }],
            'method_info' => ['required_unless:refund_destination,store_credit', 'nullable', 'string', 'max:500'],
            'reference_no' => ['nullable', 'string', 'max:120'],
            'refund_date' => ['required', 'date', 'before_or_equal:'.now(business_timezone())->toDateString()],
            'reason' => ['required', 'string', 'max:1000'],
            'meta' => ['nullable', 'array'],
            'meta.payment_details' => ['nullable', 'array'],
            'meta.payment_details.method_info' => ['nullable', 'string', 'max:500'],
        ];
    }

    protected function prepareForValidation(): void
    {
        $details = $this->input('meta.payment_details', []);
        $destination = $this->input('refund_destination', 'original_payment');

        $this->merge([
            'refund_destination' => $destination,
            'method' => $destination === 'store_credit' ? 'store_credit' : $this->input('method'),
            'method_info' => $destination === 'store_credit'
                ? 'Refunded to customer Store Credit'
                : ($this->input('method_info') ?: data_get($details, 'method_info')),
            'reference_no' => PaymentMethodDetails::reference(
                $this->input('method'),
                $this->input('reference_no'),
                is_array($details) ? $details : [],
            ),
        ]);
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            if ($this->input('refund_destination') === 'store_credit') {
                return;
            }
            $details = $this->input('meta.payment_details', []);

            foreach (PaymentMethodDetails::validationErrors(
                $this->input('method'),
                $this->input('reference_no'),
                is_array($details) ? $details : [],
            ) as $key => $message) {
                $validator->errors()->add(
                    $key === 'reference_no' ? $key : "meta.{$key}",
                    $message,
                );
            }
        });
    }
}
