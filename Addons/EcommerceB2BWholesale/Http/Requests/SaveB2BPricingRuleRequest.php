<?php

namespace Addons\EcommerceB2BWholesale\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SaveB2BPricingRuleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:150'],
            'audience_type' => ['required', Rule::in(['all_b2b', 'customer_group'])],
            'customer_group_id' => [
                Rule::requiredIf($this->input('audience_type') === 'customer_group'),
                'nullable',
                'integer',
                Rule::exists('b2b_customer_groups', 'id')->where('status', 'active'),
            ],
            'scope_type' => ['required', Rule::in(['all_products', 'category'])],
            'category_id' => [
                Rule::requiredIf($this->input('scope_type') === 'category'),
                'nullable',
                'integer',
                Rule::exists('categories', 'id')->where('module_key', 'ecommerce')->where('status', true),
            ],
            'adjustment_type' => ['required', Rule::in(['percentage', 'fixed_amount'])],
            'tiers' => ['required', 'array', 'min:1', 'max:10'],
            'tiers.*.minimum_quantity' => ['required', 'integer', 'min:1', 'max:999999'],
            'tiers.*.adjustment_value' => ['required', 'numeric', 'gt:0', 'max:999999999999.99'],
            'status' => ['required', Rule::in(['active', 'inactive'])],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            $tiers = collect($this->input('tiers', []));

            if ($tiers->pluck('minimum_quantity')->duplicates()->isNotEmpty()) {
                $validator->errors()->add('tiers', 'Each quantity must be unique.');
            }

            if ($this->input('adjustment_type') === 'percentage') {
                $tiers->each(function (array $tier, int $index) use ($validator): void {
                    if ((float) ($tier['adjustment_value'] ?? 0) > 100) {
                        $validator->errors()->add(
                            "tiers.{$index}.adjustment_value",
                            'Percentage discount cannot exceed 100.',
                        );
                    }
                });
            }
        }];
    }

    public function messages(): array
    {
        return [
            'customer_group_id.required' => 'Select the customer group that receives this price.',
            'category_id.required' => 'Select the product category this rule applies to.',
            'tiers.required' => 'Add at least one quantity discount.',
        ];
    }
}
