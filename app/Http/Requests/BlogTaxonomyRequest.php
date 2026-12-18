<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class BlogTaxonomyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $type = str_contains($this->path(), 'blog/categories') ? 'blog_categories' : 'blog_tags';
        $model = $this->route('blogCategory') ?? $this->route('blogTag');

        return [
            'name' => ['required', 'string', 'max:100'],
            'slug' => ['nullable', 'string', 'max:120', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', Rule::unique($type, 'slug')->ignore($model?->id)],
            'description' => [$type === 'blog_categories' ? 'nullable' : 'prohibited', 'string', 'max:1000'],
            'parent_id' => [$type === 'blog_categories' ? 'nullable' : 'prohibited', 'integer', Rule::exists('blog_categories', 'id')->whereNull('deleted_at'), Rule::notIn(array_filter([$model?->id]))],
            'color' => [$type === 'blog_categories' ? 'nullable' : 'prohibited', 'regex:/^#[0-9a-fA-F]{6}$/'],
            'sort_order' => [$type === 'blog_categories' ? 'nullable' : 'prohibited', 'integer', 'min:0'],
            'is_active' => ['nullable', 'boolean'],
        ];
    }
}
