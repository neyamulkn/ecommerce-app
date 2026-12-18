<?php

namespace Modules\Ecommerce\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Ecommerce\Services\EcommerceSettingsService;

class StoreEcommerceReturnRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'reason' => ['required', 'string', 'max:100'],
            'note' => ['nullable', 'string', 'max:1000'],
            'refund_destination' => [
                'nullable',
                Rule::in(['original_payment', 'store_credit']),
                function (string $attribute, mixed $value, $fail): void {
                    if ($value === 'store_credit' && ! app(EcommerceSettingsService::class)->value('store_credit.enabled', false)) {
                        $fail('Store Credit refunds are not available.');
                    }
                },
            ],
            'items' => ['required', 'array', 'min:1'],
            'items.*.order_item_id' => ['required', 'integer', 'distinct'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
        ];
    }
}
