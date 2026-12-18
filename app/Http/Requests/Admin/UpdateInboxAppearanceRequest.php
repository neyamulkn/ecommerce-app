<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateInboxAppearanceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    public function rules(): array
    {
        $color = ['required', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'];

        return [
            'colors' => ['required', 'array'],
            'colors.accent' => $color,
            'colors.panel' => $color,
            'colors.border' => $color,
            'colors.incoming_background' => $color,
            'colors.incoming_text' => $color,
            'colors.outgoing_background' => $color,
            'colors.outgoing_text' => $color,
            'colors.internal_background' => $color,
            'colors.internal_text' => $color,
            'density' => ['required', Rule::in(['compact', 'comfortable'])],
            'bubble_radius' => ['required', Rule::in(['small', 'medium', 'large'])],
            'display' => ['required', 'array'],
            'display.avatar' => ['required', 'boolean'],
            'display.author' => ['required', 'boolean'],
            'display.timestamp' => ['required', 'boolean'],
            'display.attachments' => ['required', 'boolean'],
            'display.attachment_previews' => ['required', 'boolean'],
            'display.day_dividers' => ['required', 'boolean'],
            'display.delivery_status' => ['required', 'boolean'],
            'display.edited' => ['required', 'boolean'],
            'display.internal_label' => ['required', 'boolean'],
            'display.message_actions' => ['required', 'boolean'],
        ];
    }
}
