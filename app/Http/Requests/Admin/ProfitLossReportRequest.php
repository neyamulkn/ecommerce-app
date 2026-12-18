<?php

namespace App\Http\Requests\Admin;

use Carbon\Carbon;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class ProfitLossReportRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'date_from' => ['required', 'date'],
            'date_to' => ['required', 'date', 'after_or_equal:date_from'],
            'basis' => ['required', Rule::in(['cash', 'accrual'])],
            'module_key' => ['nullable', 'string', 'max:80'],
            'refresh' => ['nullable', 'boolean'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if (! $this->filled('date_from') || ! $this->filled('date_to')) {
                    return;
                }

                try {
                    $days = Carbon::parse($this->input('date_from'))->diffInDays(Carbon::parse($this->input('date_to')));
                    if ($days > 731) {
                        $validator->errors()->add('date_to', 'The report period cannot exceed two years.');
                    }
                } catch (\Throwable) {
                    // The date validation rules provide the relevant message.
                }
            },
        ];
    }
}
