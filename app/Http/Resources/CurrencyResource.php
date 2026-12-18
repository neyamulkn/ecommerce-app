<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CurrencyResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'code' => $this->code,
            'name' => $this->name,
            'symbol' => $this->symbol,
            'symbol_position' => $this->symbol_position,
            'decimal_places' => $this->decimal_places,
            'decimal_separator' => $this->decimal_separator,
            'thousand_separator' => $this->thousand_separator,
            'is_base' => $this->is_base,
            'exchange_rate' => $this->exchange_rate,
            'rate_source' => $this->rate_source,
            'rate_updated_at' => $this->rate_updated_at?->toIso8601String(),
            'reference_currency' => \App\Services\CurrencyService::REFERENCE_CURRENCY,
            'status' => $this->status,
            'created_at' => optional($this->created_at)->toISOString(),
            'updated_at' => optional($this->updated_at)->toISOString(),
        ];
    }
}
