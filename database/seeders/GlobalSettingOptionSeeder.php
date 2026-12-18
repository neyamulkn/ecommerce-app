<?php

namespace Database\Seeders;

use App\Models\SettingOption;
use Illuminate\Database\Seeder;

class GlobalSettingOptionSeeder extends Seeder
{
    public function run(): void
    {
        $groups = [
            'booking_sources' => [
                ['key' => 'walk_in', 'name' => 'Walk-in', 'color' => '#0f766e'],
                ['key' => 'phone_call', 'name' => 'Phone Call', 'color' => '#0891b2'],
                ['key' => 'website', 'name' => 'Website', 'color' => '#2563eb'],
                ['key' => 'facebook', 'name' => 'Facebook', 'color' => '#1d4ed8'],
                ['key' => 'whatsapp', 'name' => 'WhatsApp', 'color' => '#16a34a'],
                ['key' => 'lead', 'name' => 'Lead', 'color' => '#ea580c', 'is_default' => true],
                ['key' => 'referral', 'name' => 'Referral', 'color' => '#7c3aed'],
                ['key' => 'manual', 'name' => 'Manual', 'color' => '#7c3aed'],
            ],
            'customer_types' => [
                ['key' => 'individual', 'name' => 'Individual', 'color' => '#2563eb', 'is_default' => true],
                ['key' => 'corporate', 'name' => 'Corporate', 'color' => '#7c3aed'],
                ['key' => 'company', 'name' => 'Company', 'color' => '#0f766e'],
                ['key' => 'agent', 'name' => 'Reseller', 'color' => '#ea580c'],
                ['key' => 'group', 'name' => 'Group', 'color' => '#0891b2'],
            ],
            'customer_statuses' => [
                ['key' => 'active', 'name' => 'Active', 'color' => '#059669', 'is_default' => true],
                ['key' => 'prospect', 'name' => 'Prospect', 'color' => '#2563eb'],
                ['key' => 'inactive', 'name' => 'Inactive', 'color' => '#64748b'],
                ['key' => 'blocked', 'name' => 'Blocked', 'color' => '#dc2626'],
            ],
            'customer_groups' => [
                ['key' => 'vip', 'name' => 'VIP', 'color' => '#ca8a04'],
                ['key' => 'repeat', 'name' => 'Repeat', 'color' => '#16a34a'],
                ['key' => 'corporate', 'name' => 'Corporate', 'color' => '#7c3aed'],
                ['key' => 'agent', 'name' => 'Reseller', 'color' => '#ea580c'],
                ['key' => 'regular', 'name' => 'Regular', 'color' => '#2563eb'],
            ],
            'supplier_types' => [
                ['key' => 'general_vendor', 'name' => 'General Vendor'],
                ['key' => 'manufacturer', 'name' => 'Manufacturer / Wholesaler'],
                ['key' => 'courier_logistics', 'name' => 'Courier / Logistics'],
                ['key' => 'landlord', 'name' => 'Landlord / Property Owner'],
                ['key' => 'professional_service', 'name' => 'Professional Service Provider'],
                ['key' => 'government_authority', 'name' => 'Government / Authority'],
                ['key' => 'individual_contractor', 'name' => 'Individual Contractor'],
            ],
            'priorities' => [
                ['key' => 'low', 'name' => 'Low', 'color' => '#64748b'],
                ['key' => 'medium', 'name' => 'Medium', 'color' => '#ca8a04', 'is_default' => true],
                ['key' => 'high', 'name' => 'High', 'color' => '#ea580c'],
                ['key' => 'urgent', 'name' => 'Urgent', 'color' => '#dc2626'],
            ],
            'tags' => [
                ['key' => 'vip', 'name' => 'VIP', 'color' => '#ca8a04'],
                ['key' => 'repeat', 'name' => 'Repeat', 'color' => '#16a34a'],
                ['key' => 'corporate', 'name' => 'Corporate', 'color' => '#7c3aed'],
                ['key' => 'hot_lead', 'name' => 'Hot Lead', 'color' => '#dc2626'],
                ['key' => 'agent', 'name' => 'Reseller', 'color' => '#ea580c'],
            ],
        ];

        foreach ($groups as $group => $options) {
            foreach (array_values($options) as $index => $option) {
                SettingOption::query()->updateOrCreate(
                    [
                        'module' => 'global',
                        'group' => $group,
                        'key' => $option['key'],
                    ],
                    [
                        'name' => $option['name'],
                        'color' => $option['color'] ?? '#64748b',
                        'icon' => $option['icon'] ?? null,
                        'is_default' => $option['is_default'] ?? false,
                        'is_system' => $option['is_system'] ?? false,
                        'is_active' => true,
                        'sort_order' => $option['sort_order'] ?? ($index + 1) * 10,
                        'metadata' => null,
                    ]
                );
            }
        }
    }
}
