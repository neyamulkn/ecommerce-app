<?php

namespace Modules\HRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveShiftRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $shift = $this->route('shift');
        $presenceRules = $shift ? ['sometimes', 'required'] : ['required'];

        return [
            'name' => [
                ...$presenceRules,
                'string',
                'max:190',
                Rule::unique('hrm_shifts', 'name')->ignore($shift?->id),
            ],
            'start_time' => [...$presenceRules, 'date_format:H:i'],
            'end_time' => [...$presenceRules, 'date_format:H:i'],
            'grace_minutes' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:120'],
            'break_minutes' => ['sometimes', 'integer', 'min:0', 'max:480'],
            'half_day_threshold_minutes' => ['sometimes', 'nullable', 'integer', 'min:30', 'max:720'],
            'weekend_days' => ['sometimes', 'array'],
            'weekend_days.*' => ['in:mon,tue,wed,thu,fri,sat,sun'],
            'overtime_eligible' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            $threshold = $this->input('half_day_threshold_minutes');

            if ($threshold === null || $threshold === '') {
                return;
            }

            $shift = $this->route('shift');
            $start = $this->input('start_time', $shift?->start_time);
            $end = $this->input('end_time', $shift?->end_time);
            $breakMinutes = (int) $this->input('break_minutes', $shift?->break_minutes ?? 0);

            if (! $start || ! $end) {
                return;
            }

            $startMinutes = $this->timeToMinutes($start);
            $endMinutes = $this->timeToMinutes($end);

            if ($endMinutes <= $startMinutes) {
                $endMinutes += 24 * 60;
            }

            $netShiftMinutes = max(0, $endMinutes - $startMinutes - $breakMinutes);

            if ((int) $threshold >= $netShiftMinutes) {
                $validator->errors()->add('half_day_threshold_minutes', 'Half Day threshold must be less than the net shift duration.');
            }
        }];
    }

    private function timeToMinutes(string $time): int
    {
        [$hours, $minutes] = array_pad(array_map('intval', explode(':', $time)), 2, 0);

        return ($hours * 60) + $minutes;
    }
}
