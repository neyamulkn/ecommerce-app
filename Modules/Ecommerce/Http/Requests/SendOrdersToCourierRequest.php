<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SendOrdersToCourierRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'courier' => ['required', 'string', 'max:40'],
            // Each parcel is one call to the courier, so the batch has to fit in one request.
            'order_ids' => ['required', 'array', 'min:1', 'max:30'],
            'order_ids.*' => ['integer', 'distinct'],
        ];
    }
}
