<?php

namespace Modules\HRM\Http\Requests;

use Carbon\Carbon;
use Illuminate\Foundation\Http\FormRequest;

class PayrollPeriodRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'frequency' => ['required', 'string', 'in:monthly,weekly,biweekly'],
            'month' => ['required_if:frequency,monthly', 'integer', 'min:1', 'max:12'],
            'year' => ['required_if:frequency,monthly', 'integer', 'min:2000', 'max:2100'],
            'period_start' => ['required_unless:frequency,monthly', 'date'],
        ];
    }

    public function frequency(): string
    {
        return (string) $this->validated('frequency');
    }

    public function periodStart(): Carbon
    {
        if ($this->frequency() === 'monthly') {
            return Carbon::create(
                (int) $this->validated('year'),
                (int) $this->validated('month'),
                1
            )->startOfMonth();
        }

        return Carbon::parse((string) $this->validated('period_start'))->startOfDay();
    }

    public function periodEnd(): Carbon
    {
        $start = $this->periodStart();

        if ($this->frequency() === 'monthly') {
            return $start->copy()->endOfMonth()->startOfDay();
        }

        return $start->copy()->addDays($this->frequency() === 'weekly' ? 6 : 13);
    }
}
