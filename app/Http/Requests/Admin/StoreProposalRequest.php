<?php

namespace App\Http\Requests\Admin;

use App\Services\FinanceSettingsService;
use App\Services\Invoice\CommercialItemCalculator;
use App\Services\Modules\ModuleOptionService;
use App\Support\RichTextSanitizer;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreProposalRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'exchange_rate' => ['nullable', 'numeric', 'min:0.00000001', 'max:999999999999', 'decimal:0,8'],
            'exchange_rate_date' => ['nullable', 'date'],
            'customer_type' => ['required', Rule::in(['existing', 'lead', 'walk_in'])],
            'customer_id' => [
                'nullable',
                'required_if:customer_type,existing',
                'integer',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if ($value && ! app(ModuleOptionService::class)->findRelatedRecord('customer', $value, $this->user())) {
                        $fail('The selected customer is unavailable.');
                    }
                },
            ],
            'billing_name' => ['required', 'string', 'max:255'],
            'billing_email' => ['nullable', 'email', 'max:255'],
            'billing_phone' => ['nullable', 'string', 'max:50'],
            'billing_address' => ['nullable', 'string', 'max:2000'],
            'reference_no' => ['nullable', 'string', 'max:120'],
            'lead_id' => [
                'nullable',
                'required_if:customer_type,lead',
                'integer',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if ($value && ! app(ModuleOptionService::class)->findRelatedRecord('lead', $value, $this->user())) {
                        $fail('The selected lead is unavailable.');
                    }
                },
            ],
            'title' => ['required', 'string', 'max:255'],
            'assigned_to' => [
                'nullable',
                'integer',
                Rule::exists('users', 'id')->where(fn ($query) => $query
                    ->where('user_type', 'admin')
                    ->where('status', 'active')),
            ],
            'content' => ['required', 'string', 'max:200000'],
            'currency' => ['required', 'string', 'max:10', 'exists:currencies,code'],
            'proposal_date' => ['required', 'date'],
            'expiry_date' => ['required', 'date', 'after_or_equal:proposal_date'],
            'expected_start_date' => ['nullable', 'date', 'after_or_equal:proposal_date'],
            'items' => ['present', 'array'],
            'items.*.title' => ['required', 'string', 'max:255'],
            'items.*.description' => ['nullable', 'string', 'max:2000'],
            'items.*.quantity' => ['required', 'numeric', 'min:0.01'],
            'items.*.unit' => ['required', 'string', 'max:30'],
            'items.*.unit_price' => ['required', 'numeric', 'min:0'],
            'items.*.discount_type' => ['required', Rule::in(['fixed', 'percentage'])],
            'items.*.discount_value' => ['required', 'numeric', 'min:0'],
            'items.*.tax_type' => ['required', Rule::in(['fixed', 'percentage'])],
            'items.*.tax_value' => ['required', 'numeric', 'min:0'],
            'items.*.source_type' => ['nullable', 'string', 'max:50'],
            'items.*.source_id' => ['nullable', 'integer', 'min:1'],
            'discount_type' => ['required', Rule::in(['fixed', 'percentage'])],
            'discount_value' => ['required', 'numeric', 'min:0'],
            'tax_type' => ['required', Rule::in(['fixed', 'percentage'])],
            'tax_value' => ['required', 'numeric', 'min:0'],
            'additional_charge' => ['nullable', 'numeric', 'min:0'],
            'action' => ['required', Rule::in(['draft', 'issue'])],
            'internal_note' => ['nullable', 'string', 'max:5000'],
            'terms' => ['nullable', 'string', 'max:10000'],
        ];
    }

    public function messages(): array
    {
        return ['items.*.title.required' => 'Pricing item :position name is required.'];
    }

    protected function prepareForValidation(): void
    {
        $isCreating = ! $this->route('proposal');
        $defaults = app(FinanceSettingsService::class)->proposalDefaults();
        $normalized = [
            'discount_type' => $this->input('discount_type', 'fixed'),
            'discount_value' => $this->input('discount_value', 0),
            'tax_type' => $this->input('tax_type', 'percentage'),
            'tax_value' => $this->input('tax_value', 0),
        ];

        if ($isCreating && filled($this->input('proposal_date')) && blank($this->input('expiry_date'))) {
            try {
                $normalized['expiry_date'] = CarbonImmutable::parse($this->input('proposal_date'))
                    ->addDays($defaults['validity_days'])
                    ->toDateString();
            } catch (\Throwable) {
                // Let the date validation rules return the user-facing error.
            }
        }

        if ($isCreating && ! $this->exists('terms')) {
            $normalized['terms'] = $defaults['terms'] ?: null;
        }

        $terms = array_key_exists('terms', $normalized) ? $normalized['terms'] : $this->input('terms');
        if ($this->exists('terms') || array_key_exists('terms', $normalized)) {
            $normalized['terms'] = RichTextSanitizer::sanitize($terms) ?: null;
        }

        $normalized['content'] = RichTextSanitizer::sanitize($this->input('content'));
        $normalized['currency'] = strtoupper(trim((string) $this->input('currency')));
        $normalized['customer_id'] = $this->input('customer_type') === 'existing'
            ? $this->input('customer_id')
            : null;
        $normalized['lead_id'] = $this->input('customer_type') === 'lead'
            ? $this->input('lead_id')
            : null;
        if (is_array($this->input('items'))) {
            $normalized['items'] = collect($this->input('items'))->map(fn ($item): array => [
                ...(is_array($item) ? $item : []),
                'unit' => trim((string) data_get($item, 'unit')) ?: 'Item',
                'discount_type' => data_get($item, 'discount_type', 'fixed'),
                'discount_value' => data_get($item, 'discount_value', 0),
                'tax_type' => 'percentage',
                'tax_value' => 0,
            ])->all();
        }

        if ($normalized) {
            $this->merge($normalized);
        }
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            $plainContent = trim(html_entity_decode(strip_tags((string) $this->input('content'))));
            if ($plainContent === '' && ! str_contains((string) $this->input('content'), '<img')) {
                $validator->errors()->add('content', 'Add proposal content before saving.');
            }

            if ($this->input('customer_type') === 'walk_in'
                && blank($this->input('billing_email')) && blank($this->input('billing_phone'))) {
                $validator->errors()->add('billing_phone', 'Add a phone number or email so the customer can receive this proposal.');
            }

            if ($validator->errors()->hasAny([
                'items',
                'items.*.quantity',
                'items.*.unit_price',
                'items.*.discount_type',
                'items.*.discount_value',
                'discount_type',
                'discount_value',
                'tax_type',
                'tax_value',
            ])) {
                return;
            }

            $calculator = app(CommercialItemCalculator::class);
            $discountErrors = $calculator->discountValidationErrors($this->input('items', []));
            foreach ($discountErrors as $key => $message) {
                $validator->errors()->add($key, $message);
            }
            if ($discountErrors !== []) {
                return;
            }

            $lineTotal = $calculator->totals($this->input('items', []))['line_total'];
            $discountValue = (float) $this->input('discount_value', 0);
            $discountAmount = $this->input('discount_type') === 'percentage'
                ? round($lineTotal * $discountValue / 100, 2)
                : round($discountValue, 2);

            if (($this->input('discount_type') === 'percentage' && $discountValue > 100)
                || $discountAmount > $lineTotal) {
                $validator->errors()->add('discount_value', 'Additional discount cannot exceed the proposal item total.');
            }
            if ($this->input('tax_type') === 'percentage' && (float) $this->input('tax_value', 0) > 100) {
                $validator->errors()->add('tax_value', 'Tax percentage cannot exceed 100%.');
            }
        });
    }
}
