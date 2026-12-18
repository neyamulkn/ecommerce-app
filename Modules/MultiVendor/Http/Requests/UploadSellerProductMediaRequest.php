<?php

namespace Modules\MultiVendor\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UploadSellerProductMediaRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user('seller') !== null;
    }

    public function rules(): array
    {
        return [
            'file_type' => ['required', Rule::in(['image', 'video'])],
            'file' => [
                'required',
                'file',
                $this->input('file_type') === 'video'
                    ? 'mimes:mp4,webm,mov'
                    : 'mimes:jpg,jpeg,png,webp',
                'max:'.($this->input('file_type') === 'video' ? 51200 : 5120),
            ],
        ];
    }
}
