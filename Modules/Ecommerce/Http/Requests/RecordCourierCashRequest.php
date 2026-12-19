<?php

namespace Modules\Ecommerce\Http\Requests;

use App\Support\PaymentMethodDetails;
use Illuminate\Foundation\Http\FormRequest;

class RecordCourierCashRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'method' => ['required', 'string', 'max:50', PaymentMethodDetails::allowedRule('receive')],
            'reference_no' => ['nullable', 'string', 'max:150'],
            'parcels' => ['required', 'array', 'min:1', 'max:100'],
            'parcels.*.id' => ['required', 'integer', 'distinct'],
            'parcels.*.amount' => ['required', 'numeric', 'min:0'],
        ];
    }
}
