<?php

namespace Modules\BusinessShowcase\Http\Requests;

use Illuminate\Database\Query\Builder;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class BusinessShowcaseProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $productId = $this->route('businessShowcaseProduct')?->id;

        return [
            'category_id' => [
                'nullable',
                'integer',
                Rule::exists('categories', 'id')->where(
                    fn (Builder $query) => $query->where('module_key', 'business-showcase')->whereNull('deleted_at')
                ),
            ],
            'brand_id' => ['nullable', 'integer', Rule::exists('business_showcase_brands', 'id')->whereNull('deleted_at')],
            'name' => ['required', 'string', 'max:180'],
            'slug' => ['nullable', 'string', 'max:200', Rule::unique('business_showcase_products', 'slug')->ignore($productId)],
            'sku' => ['nullable', 'string', 'max:100', Rule::unique('business_showcase_products', 'sku')->ignore($productId)],
            'model' => ['nullable', 'string', 'max:150'],
            'short_description' => ['nullable', 'string', 'max:1000'],
            'description' => ['nullable', 'string'],
            'price' => ['nullable', 'numeric', 'min:0', 'max:999999999999.99'],
            'show_price' => ['sometimes', 'boolean'],
            'thumbnail' => ['nullable', 'string', 'max:2048'],
            'video_type' => ['nullable', 'required_with:video_url', Rule::in(['local', 'youtube', 'vimeo', 'url'])],
            'video_url' => [
                'nullable',
                'required_with:video_type',
                'string',
                'max:2048',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    $url = trim((string) $value);
                    $isSafeLocalPath = str_starts_with($url, '/') && ! str_starts_with($url, '//');
                    $isSafeRemoteUrl = filter_var($url, FILTER_VALIDATE_URL)
                        && in_array(parse_url($url, PHP_URL_SCHEME), ['http', 'https'], true);

                    if (! $isSafeLocalPath && ! $isSafeRemoteUrl) {
                        $fail('The video must use a valid local path or an HTTP/HTTPS URL.');
                    }
                },
            ],
            'status' => ['sometimes', Rule::in(['draft', 'published', 'archived'])],
            'is_featured' => ['sometimes', 'boolean'],
            'meta_title' => ['nullable', 'string', 'max:70'],
            'meta_description' => ['nullable', 'string', 'max:170'],
            'gallery_media_ids' => ['sometimes', 'array'],
            'gallery_media_ids.*' => ['integer', 'distinct', 'exists:media,id'],
            'specifications' => ['sometimes', 'array'],
            'specifications.*.label' => ['required_with:specifications', 'string', 'max:180'],
            'specifications.*.value' => ['required_with:specifications', 'string', 'max:5000'],
            'specifications.*.sort_order' => ['nullable', 'integer', 'min:0'],
        ];
    }
}
