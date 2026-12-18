<?php

namespace App\Http\Requests\Admin;

use App\Services\SocialSettingsService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateSocialSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'social_links' => ['sometimes', 'array', 'max:'.count(SocialSettingsService::PLATFORMS)],
            'social_links.*.platform' => [
                'required',
                'string',
                Rule::in(SocialSettingsService::PLATFORMS),
            ],
            'social_links.*.url' => ['required', 'url:http,https', 'max:2048'],
            'social_links.*.visual_type' => [
                'sometimes',
                'string',
                Rule::in(['icon', 'image', 'none']),
            ],
            'social_links.*.image' => [
                'nullable',
                'string',
                'max:2048',
                'regex:#^(https?://|/storage/)#i',
            ],
            'social_links.*.label' => [
                'nullable',
                'string',
                'max:100',
                'required_if:social_links.*.platform,other',
            ],
            'social_profiles' => ['sometimes', 'array'],
            'social_profiles.website' => ['nullable', 'url:http,https', 'max:2048'],
            'social_profiles.facebook' => ['nullable', 'url:http,https', 'max:2048'],
            'social_profiles.instagram' => ['nullable', 'url:http,https', 'max:2048'],
            'social_profiles.youtube' => ['nullable', 'url:http,https', 'max:2048'],
            'social_profiles.linkedin' => ['nullable', 'url:http,https', 'max:2048'],
            'social_profiles.whatsapp' => ['nullable', 'url:http,https', 'max:2048'],
            'social_profiles.telegram' => ['nullable', 'url:http,https', 'max:2048'],
            'social_profiles.tripadvisor' => ['nullable', 'url:http,https', 'max:2048'],
            'social_profiles.x' => ['nullable', 'url:http,https', 'max:2048'],
            'social_profiles.tiktok' => ['nullable', 'url:http,https', 'max:2048'],
            'social_profiles.pinterest' => ['nullable', 'url:http,https', 'max:2048'],
            'social_profiles.location' => ['nullable', 'url:http,https', 'max:2048'],
            'social_profiles.google_business' => ['nullable', 'url:http,https', 'max:2048'],
            'social_profiles.trustpilot' => ['nullable', 'url:http,https', 'max:2048'],
            'social_profiles.threads' => ['nullable', 'url:http,https', 'max:2048'],
            'social_profiles.snapchat' => ['nullable', 'url:http,https', 'max:2048'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $seenPlatforms = [];
                $links = $this->input('social_links', []);

                if (! is_array($links)) {
                    return;
                }

                foreach ($links as $index => $link) {
                    if (! is_array($link)) {
                        continue;
                    }

                    $platform = $link['platform'] ?? null;

                    if ($platform === 'other' || ! is_string($platform)) {
                        continue;
                    }

                    if (isset($seenPlatforms[$platform])) {
                        $validator->errors()->add(
                            "social_links.{$index}.platform",
                            'This social platform has already been added.'
                        );
                    }

                    $seenPlatforms[$platform] = true;
                }
            },
        ];
    }
}
