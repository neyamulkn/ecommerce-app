<?php

namespace Modules\MultiVendor\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveSellerCommissionRuleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:150'],
            'scope' => ['required', Rule::in([
                'seller_category',
                'seller',
                'category',
                'global_price_band',
                'global_default',
            ])],
            'seller_id' => ['nullable', 'integer', 'exists:sellers,id'],
            'category_id' => [
                'nullable',
                'integer',
                Rule::exists('categories', 'id')->where('module_key', 'ecommerce'),
            ],
            'calculation_type' => ['nullable', Rule::in(['percentage', 'fixed_per_item', 'percentage_plus_fixed'])],
            'percentage_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'fixed_amount' => ['nullable', 'numeric', 'min:0', 'max:999999999999.99'],
            'price_bands' => ['nullable', 'array', 'max:50'],
            'price_bands.*.minimum_amount' => ['required', 'numeric', 'min:0', 'max:999999999999.99'],
            'price_bands.*.maximum_amount' => ['nullable', 'numeric', 'gt:price_bands.*.minimum_amount', 'max:999999999999.99'],
            'price_bands.*.calculation_type' => ['required', Rule::in(['percentage', 'fixed_per_item', 'percentage_plus_fixed'])],
            'price_bands.*.percentage_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'price_bands.*.fixed_amount' => ['nullable', 'numeric', 'min:0', 'max:999999999999.99'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', 'after:starts_at'],
            'is_active' => ['required', 'boolean'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            $scope = $this->input('scope');
            if (in_array($scope, ['seller', 'seller_category'], true) && ! $this->filled('seller_id')) {
                $validator->errors()->add('seller_id', 'Select a seller for this rule.');
            }
            if (in_array($scope, ['category', 'seller_category'], true) && ! $this->filled('category_id')) {
                $validator->errors()->add('category_id', 'Select a category for this rule.');
            }
            if ($scope === 'global_default' && ! $this->boolean('is_active')) {
                $validator->errors()->add('is_active', 'Global Default must stay active. Use the marketplace commission setting to turn commission off.');
            }

            if ($scope === 'global_price_band') {
                $this->validateBands($validator);

                return;
            }

            $this->validateCalculation(
                $validator,
                (string) $this->input('calculation_type'),
                $this->input('percentage_rate'),
                $this->input('fixed_amount'),
                '',
            );
        }];
    }

    private function validateBands(Validator $validator): void
    {
        $bands = collect($this->input('price_bands', []))
            ->sortBy(fn (array $band): float => (float) ($band['minimum_amount'] ?? 0))
            ->values();
        if ($bands->isEmpty()) {
            $validator->errors()->add('price_bands', 'Add at least one product price band.');

            return;
        }

        $expectedMinimum = 0.0;
        foreach ($bands as $index => $band) {
            $minimum = (float) ($band['minimum_amount'] ?? 0);
            $maximum = filled($band['maximum_amount'] ?? null) ? (float) $band['maximum_amount'] : null;
            if (abs($minimum - $expectedMinimum) > 0.001) {
                $validator->errors()->add("price_bands.{$index}.minimum_amount", 'Price bands must be continuous and start from 0.');
            }
            if ($maximum === null && $index !== $bands->count() - 1) {
                $validator->errors()->add("price_bands.{$index}.maximum_amount", 'Only the final price band can have no maximum.');
            }
            if ($maximum !== null) {
                $expectedMinimum = $maximum;
            }
            $this->validateCalculation(
                $validator,
                (string) ($band['calculation_type'] ?? ''),
                $band['percentage_rate'] ?? null,
                $band['fixed_amount'] ?? null,
                "price_bands.{$index}.",
            );
        }
        if (filled($bands->last()['maximum_amount'] ?? null)) {
            $validator->errors()->add('price_bands', 'The final price band must have no maximum.');
        }
    }

    private function validateCalculation(
        Validator $validator,
        string $type,
        mixed $percentageRate,
        mixed $fixedAmount,
        string $prefix,
    ): void {
        if (in_array($type, ['percentage', 'percentage_plus_fixed'], true) && ! is_numeric($percentageRate)) {
            $validator->errors()->add($prefix.'percentage_rate', 'Enter a percentage rate.');
        }
        if (in_array($type, ['fixed_per_item', 'percentage_plus_fixed'], true) && ! is_numeric($fixedAmount)) {
            $validator->errors()->add($prefix.'fixed_amount', 'Enter a fixed amount per item.');
        }
    }
}
