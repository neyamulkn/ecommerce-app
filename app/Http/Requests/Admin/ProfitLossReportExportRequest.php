<?php

namespace App\Http\Requests\Admin;

use Illuminate\Validation\Rule;

class ProfitLossReportExportRequest extends ProfitLossReportRequest
{
    public function rules(): array
    {
        return array_merge(parent::rules(), [
            'content' => ['required', Rule::in(['summary', 'detailed'])],
            'format' => ['required', Rule::in(['xlsx', 'csv'])],
        ]);
    }
}
