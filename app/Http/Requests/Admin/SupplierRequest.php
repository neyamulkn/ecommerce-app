<?php

namespace App\Http\Requests\Admin;

use App\Models\SettingOption;
use App\Services\FinanceSettingsService;
use App\Services\SupplierService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SupplierRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $currentType = $this->route('supplier')?->type;

        return [
            'name' => ['required', 'string', 'max:190'],
            'type' => [
                'required',
                function (string $attribute, mixed $value, \Closure $fail) use ($currentType): void {
                    $exists = SettingOption::query()
                        ->where('module', SupplierService::TYPE_MODULE)
                        ->where('group', SupplierService::TYPE_GROUP)
                        ->where('key', $value)
                        ->where(fn ($query) => $query
                            ->where('is_active', true)
                            ->when($currentType, fn ($query) => $query->orWhere('key', $currentType)))
                        ->exists();

                    if ($exists) {
                        return;
                    }

                    $fail('Select a valid active supplier type.');
                },
            ],
            'contact_person' => ['nullable', 'string', 'max:190'],
            'phone' => ['nullable', 'string', 'max:50'],
            'email' => ['nullable', 'email', 'max:190'],
            'address' => ['nullable', 'string', 'max:1000'],
            'tax_no' => ['nullable', 'string', 'max:120'],
            'payment_terms_days' => ['required', 'integer', 'min:0', 'max:365'],
            'bank_details' => ['nullable', 'string', 'max:2000'],
            'note' => ['nullable', 'string', 'max:2000'],
            'status' => ['nullable', Rule::in(['active', 'inactive'])],
        ];
    }

    protected function prepareForValidation(): void
    {
        if (! $this->route('supplier') && ! $this->exists('payment_terms_days')) {
            $this->merge(app(FinanceSettingsService::class)->supplierDefaults());
        }
    }
}
