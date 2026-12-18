<?php

namespace Addons\SellerSubscriptions\Services;

class SellerSubscriptionFeatureRegistry
{
    /** @return array<string, array{type:string,label:string}> */
    public function definitions(): array
    {
        return [
            'product_listing_limit' => ['type' => 'integer', 'label' => 'Published products'],
            'staff_account_limit' => ['type' => 'integer', 'label' => 'Staff accounts'],
            'offer_creation_limit' => ['type' => 'integer', 'label' => 'Active offers'],
            'coupon_creation_limit' => ['type' => 'integer', 'label' => 'Active coupons'],
            'campaign_participation' => ['type' => 'boolean', 'label' => 'Admin campaign participation'],
            'advanced_reports' => ['type' => 'boolean', 'label' => 'Advanced reports'],
            'bulk_product_tools' => ['type' => 'boolean', 'label' => 'Bulk product import/export'],
            'priority_support' => ['type' => 'boolean', 'label' => 'Priority support'],
        ];
    }

    /** @return array<int, array{feature_key:string,value_type:string,value:string|null}> */
    public function normalize(array $values): array
    {
        $rows = [];

        foreach ($this->definitions() as $key => $definition) {
            $value = $values[$key] ?? null;
            if ($definition['type'] === 'integer' && ($value === null || $value === '')) {
                continue;
            }

            $rows[] = [
                'feature_key' => $key,
                'value_type' => $definition['type'],
                'value' => $definition['type'] === 'boolean'
                    ? ((bool) $value ? '1' : '0')
                    : (string) $value,
            ];
        }

        return $rows;
    }
}
