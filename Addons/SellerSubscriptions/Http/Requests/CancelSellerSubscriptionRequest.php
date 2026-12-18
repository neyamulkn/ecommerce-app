<?php

namespace Addons\SellerSubscriptions\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CancelSellerSubscriptionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [];
    }
}
