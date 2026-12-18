<?php

namespace App\Http\Requests\Admin;

use App\Services\SupplierService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SupplierTypeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $supplierType = $this->route('supplierType');

        return [
            'name' => [
                'required',
                'string',
                'max:190',
                Rule::unique('setting_options', 'name')
                    ->where(fn ($query) => $query
                        ->where('module', SupplierService::TYPE_MODULE)
                        ->where('group', SupplierService::TYPE_GROUP)
                        ->whereNull('deleted_at'))
                    ->ignore($supplierType?->id),
            ],
            'is_active' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:10000'],
        ];
    }
}
