<?php

namespace Modules\BusinessShowcase\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\BusinessShowcase\Models\BusinessShowcaseEntry;

class BusinessShowcaseEntryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:180'],
            'short_description' => ['nullable', 'string', 'max:1000'],
            'content' => ['nullable', 'string'],
            'featured_image' => ['nullable', 'string', 'max:2048'],
            'website_url' => ['nullable', 'url', 'max:2048'],
            'started_at' => ['nullable', 'date'],
            'completed_at' => ['nullable', 'date', 'after_or_equal:started_at'],
            'status' => ['sometimes', Rule::in(['draft', 'published', 'archived'])],
            'is_featured' => ['sometimes', 'boolean'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:1000'],
            'extra_data' => ['nullable', 'array'],
            'extra_data.temperature' => ['nullable', 'string', 'max:255'],
            'extra_data.function' => ['nullable', 'string', 'max:1000'],
            'extra_data.suitable_for' => ['nullable', 'string', 'max:1000'],
            'extra_data.industry_icon' => ['nullable', 'string', 'max:50'],
            'extra_data.key_activities' => ['nullable', 'string', 'max:2000'],
            'extra_data.deliverables' => ['nullable', 'string', 'max:1000'],
            'gallery_media_ids' => ['sometimes', 'array'],
            'gallery_media_ids.*' => ['integer', 'distinct', 'exists:media,id'],
        ];
    }

    protected function prepareForValidation(): void
    {
        abort_unless(in_array($this->route('entryType'), BusinessShowcaseEntry::TYPES, true), 404);
    }
}
