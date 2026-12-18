<?php

namespace App\Services;

use App\Models\SiteSetting;
use Illuminate\Support\Facades\DB;

class FinanceSettingsService
{
    public const PREFIX_FIELDS = [
        'invoice_prefix',
        'quotation_prefix',
        'proposal_prefix',
        'expense_prefix',
        'payment_prefix',
        'supplier_prefix',
    ];

    public const DEFAULTS = [
        'invoice_prefix' => 'INV-',
        'invoice_due_days' => 7,
        'invoice_terms' => '',
        'quotation_prefix' => 'QTN-',
        'quotation_validity_days' => 7,
        'quotation_terms' => '',
        'proposal_prefix' => 'PRP-',
        'proposal_validity_days' => 14,
        'proposal_terms' => '',
        'expense_prefix' => 'EXP-',
        'expense_due_days' => 7,
        'enable_customer_charges' => true,
        'customer_charge_method' => 'whole_expense',
        'customer_charge_invoice_creation' => 'manual',
        'customer_charge_invoice_status' => 'draft',
        'payment_prefix' => 'PAY-',
        'supplier_prefix' => 'SUP-',
        'supplier_payment_terms_days' => 15,
    ];

    public function all(): array
    {
        $saved = site_settings('finance_settings', [], null, true);

        return array_replace(self::DEFAULTS, is_array($saved) ? $saved : []);
    }

    public function update(array $data): array
    {
        $settings = array_replace($this->all(), $data, [
            'invoice_prefix' => $this->normalizePrefix($data['invoice_prefix']),
            'quotation_prefix' => $this->normalizePrefix($data['quotation_prefix']),
            'proposal_prefix' => $this->normalizePrefix($data['proposal_prefix']),
            'expense_prefix' => $this->normalizePrefix($data['expense_prefix']),
            'payment_prefix' => $this->normalizePrefix($data['payment_prefix']),
            'supplier_prefix' => $this->normalizePrefix($data['supplier_prefix']),
        ]);

        DB::transaction(function () use ($settings): void {
            SiteSettingService::updateOrCreate('finance_settings', $settings);
            $this->syncGeneratorPrefixes($settings);
        });

        return $settings;
    }

    public function invoiceDefaults(): array
    {
        $settings = $this->all();

        return [
            'due_days' => (int) $settings['invoice_due_days'],
            'terms' => (string) $settings['invoice_terms'],
        ];
    }

    public function quotationDefaults(): array
    {
        $settings = $this->all();

        return [
            'validity_days' => (int) $settings['quotation_validity_days'],
            'terms' => (string) $settings['quotation_terms'],
        ];
    }

    public function expenseDefaults(): array
    {
        $settings = $this->all();

        return [
            'due_days' => (int) $settings['expense_due_days'],
            'enable_customer_charges' => filter_var($settings['enable_customer_charges'], FILTER_VALIDATE_BOOLEAN),
            'customer_charge_invoice_creation' => $settings['customer_charge_invoice_creation'],
            'customer_charge_invoice_status' => $settings['customer_charge_invoice_status'],
        ];
    }

    public function proposalDefaults(): array
    {
        $settings = $this->all();

        return [
            'validity_days' => (int) $settings['proposal_validity_days'],
            'terms' => (string) $settings['proposal_terms'],
        ];
    }

    public function storeDocumentTermsAsDefaultIfEmpty(string $document, ?string $terms): bool
    {
        $field = match ($document) {
            'invoice', 'quotation', 'proposal' => "{$document}_terms",
            default => throw new \InvalidArgumentException("Unsupported finance document [{$document}]."),
        };
        $terms = trim((string) $terms);

        if ($terms === '') {
            return false;
        }

        return DB::transaction(function () use ($field, $terms): bool {
            $setting = SiteSetting::query()
                ->where('key', 'finance_settings')
                ->whereNull('lang')
                ->lockForUpdate()
                ->first();
            $saved = is_array($setting?->value) ? $setting->value : [];

            if (trim((string) ($saved[$field] ?? '')) !== '') {
                return false;
            }

            $settings = array_replace(self::DEFAULTS, $saved, [
                $field => $terms,
            ]);

            if ($setting) {
                $setting->forceFill(['value' => $settings])->save();
            } else {
                SiteSetting::query()->create([
                    'key' => 'finance_settings',
                    'lang' => null,
                    'value' => $settings,
                ]);
            }

            return true;
        });
    }

    public function supplierDefaults(): array
    {
        return ['payment_terms_days' => (int) $this->all()['supplier_payment_terms_days']];
    }

    public function prefix(string $document): string
    {
        return (string) ($this->all()["{$document}_prefix"] ?? self::DEFAULTS["{$document}_prefix"] ?? '');
    }

    public function normalizePrefix(string $prefix): string
    {
        $prefix = strtoupper(trim($prefix));

        return str_ends_with($prefix, '-') ? $prefix : $prefix.'-';
    }

    private function syncGeneratorPrefixes(array $settings): void
    {
        $generatorPrefixes = [
            'invoices.invoice_no' => $settings['invoice_prefix'],
            'quotations.quotation_no' => $settings['quotation_prefix'],
            'proposals.proposal_no' => $settings['proposal_prefix'],
            'expenses.expense_no' => $settings['expense_prefix'],
            'payment_transactions.payment_no' => $settings['payment_prefix'],
            'suppliers.supplier_no' => $settings['supplier_prefix'],
        ];

        foreach ($generatorPrefixes as $key => $prefix) {
            DB::table('code_generators')->where('key', $key)->update([
                'prefix' => $prefix,
                'updated_at' => now(),
            ]);
        }
    }
}
