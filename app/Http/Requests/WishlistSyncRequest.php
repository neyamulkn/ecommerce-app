<?php

namespace App\Http\Requests;

use App\Services\WishlistService;
use Illuminate\Foundation\Http\FormRequest;

/** The items a guest saved on this device, sent once after signing in. Unknown types are ignored by the service. */
class WishlistSyncRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'items' => ['present', 'array', 'max:'.WishlistService::LIMIT],
            'items.*.type' => ['required', 'string', 'max:32'],
            'items.*.id' => ['required', 'integer', 'min:1'],
        ];
    }
}
