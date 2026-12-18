<?php

namespace App\Http\Requests;

use App\Services\WishlistService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** One item to save: its type (an enabled module) and id; WishlistService checks that it is published. */
class WishlistItemRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'type' => ['required', 'string', Rule::in(app(WishlistService::class)->availableTypes())],
            'id' => ['required', 'integer', 'min:1'],
        ];
    }
}
