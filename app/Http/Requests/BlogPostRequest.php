<?php

namespace App\Http\Requests;

use App\Support\TimezoneDateTime;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class BlogPostRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $postId = $this->route('blogPost')?->id;

        return [
            'title' => ['required', 'string', 'max:255'],
            'slug' => ['nullable', 'string', 'max:255', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', Rule::unique('blog_posts', 'slug')->ignore($postId)],
            'excerpt' => ['nullable', 'string', 'max:1000'],
            'content' => ['required', 'string', 'max:1000000'],
            'category_id' => ['nullable', 'integer', 'exists:blog_categories,id'],
            'tag_ids' => ['nullable', 'array', 'max:30'],
            'tag_ids.*' => ['integer', 'distinct', 'exists:blog_tags,id'],
            'tag_names' => ['nullable', 'array', 'max:30'],
            'tag_names.*' => ['string', 'distinct:ignore_case', 'min:2', 'max:50'],
            'featured_image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'featured_image_url' => ['nullable', 'string', 'max:2048', 'regex:#^(https?://|/storage/)#i'],
            'seo_image_url' => ['nullable', 'string', 'max:2048', 'regex:#^(https?://|/storage/)#i'],
            'remove_featured_image' => ['nullable', 'boolean'],
            'featured_image_alt' => ['nullable', 'string', 'max:255'],
            'status' => ['required', Rule::in(['draft', 'review', 'scheduled', 'published', 'archived'])],
            'is_featured' => ['nullable', 'boolean'],
            'allow_comments' => ['nullable', 'boolean'],
            'scheduled_at' => ['bail', 'nullable', 'date', 'required_if:status,scheduled', function ($attribute, $value, $fail): void {
                if (TimezoneDateTime::toUtc($value)->lessThanOrEqualTo(now())) {
                    $fail('The scheduled publish time must be in the future.');
                }
            }],
            'seo_title' => ['nullable', 'string', 'max:70'],
            'seo_description' => ['nullable', 'string', 'max:170'],
            'canonical_url' => ['nullable', 'url:http,https', 'max:255'],
            'focus_keyword' => ['nullable', 'string', 'max:100'],
        ];
    }

    public function attributes(): array
    {
        return [
            'excerpt' => 'summary',
        ];
    }
}
