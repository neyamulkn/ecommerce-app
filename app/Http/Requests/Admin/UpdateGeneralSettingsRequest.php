<?php

namespace App\Http\Requests\Admin;

use App\Support\BusinessHours;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateGeneralSettingsRequest extends FormRequest
{
    public const DAYS = BusinessHours::DAYS;

    public const DATE_FORMATS = ['M d, Y' => 'May 22, 2026', 'd M Y' => '22 May 2026', 'Y-m-d' => '2026-05-22', 'd/m/Y' => '22/05/2026', 'm/d/Y' => '05/22/2026'];

    public const TIME_FORMATS = ['h:i A' => '10:30 AM', 'H:i' => '10:30', 'h:i a' => '10:30 am'];

    public function authorize(): bool
    {
        return true; // The settings route enforces settings permissions.
    }

    public function rules(): array
    {
        return [
            'site_url' => ['nullable', 'url', 'max:255'],
            'site_name' => ['required', 'string', 'max:190'],
            'site_tagline' => ['nullable', 'string', 'max:190'],
            'company_legal_name' => ['nullable', 'string', 'max:190'],
            'business_registration_number' => ['nullable', 'string', 'max:100'],
            'tax_id' => ['nullable', 'string', 'max:100'],
            'contact_email' => ['nullable', 'email', 'max:190'],
            'support_email' => ['nullable', 'email', 'max:190'],
            'sales_email' => ['nullable', 'email', 'max:190'],
            'phone' => ['nullable', 'string', 'max:50'],
            'whatsapp_number' => ['nullable', 'string', 'max:50'],
            'emergency_contact_number' => ['nullable', 'string', 'max:50'],
            'office_address' => ['nullable', 'string', 'max:500'],
            'business_hours_enabled' => ['sometimes', 'boolean'],
            'business_hours' => ['sometimes', 'array:'.implode(',', self::DAYS)],
            'business_hours.*' => ['array:closed,open,close'],
            'business_hours.*.closed' => ['required', 'boolean'],
            'business_hours.*.open' => ['nullable', 'date_format:H:i'],
            'business_hours.*.close' => ['nullable', 'date_format:H:i'],
            'business_hours_exceptions' => ['sometimes', 'array', 'max:100'],
            'business_hours_exceptions.*' => ['array:date,end_date,label,closed,open,close'],
            'business_hours_exceptions.*.date' => ['required', 'date_format:Y-m-d', 'distinct'],
            'business_hours_exceptions.*.end_date' => ['nullable', 'date_format:Y-m-d'],
            'business_hours_exceptions.*.label' => ['nullable', 'string', 'max:100'],
            'business_hours_exceptions.*.closed' => ['required', 'boolean'],
            'business_hours_exceptions.*.open' => ['nullable', 'date_format:H:i'],
            'business_hours_exceptions.*.close' => ['nullable', 'date_format:H:i'],
            'business_timezone' => ['required', 'string', 'max:80', 'timezone:all'],
            'currency' => [
                'nullable',
                'string',
                'size:3',
                Rule::exists('currencies', 'code')->where('status', 'active'),
            ],
            'default_country' => ['nullable', 'string', 'max:10'],
            'default_language' => [
                'nullable',
                'string',
                'max:10',
                Rule::exists('languages', 'code')->where('status', 1),
            ],
            'date_format' => ['required', 'string', Rule::in(array_keys(self::DATE_FORMATS))],
            'time_format' => ['required', 'string', Rule::in(array_keys(self::TIME_FORMATS))],
            'compact_mode' => ['required', 'boolean'],
            'show_address_hints' => ['required', 'boolean'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            $ranges = [];
            $entries = $this->input('business_hours_exceptions', []);
            foreach (is_array($entries) ? $entries : [] as $index => $entry) {
                if (! is_array($entry)) {
                    continue;
                }
                $path = 'business_hours_exceptions.'.$index;
                $start = $entry['date'] ?? null;
                $end = ($entry['end_date'] ?? null) ?: $start;
                if (! is_string($start) || ! is_string($end)
                    || $validator->errors()->has($path.'.date') || $validator->errors()->has($path.'.end_date')) {
                    continue;
                }
                if ($end < $start) {
                    $validator->errors()->add($path.'.end_date', 'End date must be on or after the start date.');

                    continue;
                }
                foreach ($ranges as [$otherStart, $otherEnd]) {
                    if ($start <= $otherEnd && $end >= $otherStart) {
                        $validator->errors()->add($path.'.date', 'These dates overlap another holiday or special-hours entry.');
                        break;
                    }
                }
                $ranges[] = [$start, $end];
            }
            if (! $this->boolean('business_hours_enabled')) {
                return;
            }
            $rows = [];
            foreach (self::DAYS as $day) {
                $rows['business_hours.'.$day] = $this->input('business_hours.'.$day);
            }
            $exceptions = $this->input('business_hours_exceptions', []);
            if (is_array($exceptions)) {
                foreach ($exceptions as $index => $row) {
                    $rows['business_hours_exceptions.'.$index] = $row;
                }
            }
            foreach ($rows as $path => $row) {
                if (! is_array($row) || ! array_key_exists('closed', $row)) {
                    $validator->errors()->add($path, 'Choose Open or Closed.');

                    continue;
                }
                if (in_array($row['closed'], [true, 1, '1'], true)) {
                    continue;
                }
                foreach (['open', 'close'] as $field) {
                    if (empty($row[$field])) {
                        $validator->errors()->add($path.'.'.$field, 'Enter the '.($field === 'open' ? 'opening' : 'closing').' time.');
                    }
                }
                if (! empty($row['open']) && $row['open'] === ($row['close'] ?? null)) {
                    $validator->errors()->add($path.'.close', 'Opening and closing times must differ. Use Closed for a day off.');
                }
            }
        }];
    }
}
