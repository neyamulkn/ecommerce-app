<?php

namespace Modules\HRM\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreAttendanceCorrectionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'date' => 'required|date',
            'requested_check_in' => 'nullable|date',
            'requested_check_out' => 'nullable|date|after_or_equal:requested_check_in',
            'requested_status' => 'nullable|in:present,absent,late,half_day,wfh,leave,holiday',
            'reason' => 'required|string|max:1000',
            'attachment' => 'nullable|file|mimes:pdf,jpg,jpeg,png|max:5120',
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            if (! $this->filled('requested_status')
                && ! $this->filled('requested_check_in')
                && ! $this->filled('requested_check_out')) {
                $validator->errors()->add('requested_status', 'Choose a status, check-in, or check-out change.');
            }
        }];
    }
}
