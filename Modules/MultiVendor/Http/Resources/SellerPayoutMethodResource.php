<?php

namespace Modules\MultiVendor\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Str;

class SellerPayoutMethodResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $number = (string) data_get($this->details, 'account_number', '');

        return [
            'id' => $this->id,
            'method_type' => $this->method_type,
            'label' => $this->label,
            'account_name' => $this->account_name,
            'account_number_masked' => $number === '' ? null : Str::mask($number, '*', 0, max(0, mb_strlen($number) - 4)),
            'provider' => data_get($this->details, 'provider'),
            'bank_name' => data_get($this->details, 'bank_name'),
            'is_default' => (bool) $this->is_default,
            'is_active' => (bool) $this->is_active,
        ];
    }
}
