<?php

namespace App\Http\Requests\Admin;

use App\Support\PaymentMethodDetails;
use Illuminate\Foundation\Http\FormRequest;

class StoreExpensePaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();

        return (bool) $user && collect(['expenses-pay', 'supplier-payments-pay', 'vendor-management-payments-manage'])
            ->contains(fn (string $permission): bool => $user->hasPermission($permission));
    }

    public function rules(): array
    {
        return [
            'amount' => ['required', 'numeric', 'min:0.01'],
            'date' => ['required', 'date'],
            'method' => ['required', 'string', PaymentMethodDetails::allowedRule('pay')],
            'method_info' => ['nullable', 'string', 'max:500'],
            'reference_no' => ['nullable', 'string', 'max:120'],
            'note' => ['nullable', 'string', 'max:1000'],
            'meta' => ['nullable', 'array'],
            'meta.payment_details' => ['nullable', 'array'],
            'meta.payment_details.method_info' => ['nullable', 'string', 'max:500'],
            'attachment' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:10240'],
        ];
    }

    protected function prepareForValidation(): void
    {
        $meta = $this->input('meta', []);
        if (is_string($meta)) {
            $meta = json_decode($meta, true);
            if (is_array($meta)) $this->merge(['meta' => $meta]);
        }
        $details = data_get($meta, 'payment_details', []);
        $this->merge([
            'method_info' => $this->input('method_info') ?: data_get($details, 'method_info'),
            'reference_no' => PaymentMethodDetails::reference($this->input('method'), $this->input('reference_no'), is_array($details) ? $details : []),
        ]);
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            $details = $this->input('meta.payment_details', []);
            foreach (PaymentMethodDetails::validationErrors($this->input('method'), $this->input('reference_no'), is_array($details) ? $details : []) as $key => $message) {
                $validator->errors()->add($key === 'reference_no' ? $key : "meta.{$key}", $message);
            }
        });
    }
}
