<?php

namespace Modules\CRM\Database\Seeders;

use App\Models\Customer;
use App\Models\User;
use App\Support\UniqueIdGenerator;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class CustomerSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            $staffId = User::query()
                ->where('user_type', 'admin')
                ->orderBy('id')
                ->value('id');
            $customers = $this->customers($staffId);

            Customer::withTrashed()
                ->whereIn('email', array_column($customers, 'email'))
                ->forceDelete();

            foreach ($customers as $customer) {
                Customer::query()->create([
                    ...$customer,
                    'customer_code' => UniqueIdGenerator::generate(
                        table: 'customers',
                        column: 'customer_code',
                        prefix: 'CUS-',
                        length: 6,
                    ),
                ]);
            }
        });
    }

    private function customers(?int $staffId): array
    {
        return [
            [
                'customer_type' => 'individual',
                'name' => 'Neyamul Kobir',
                'company_name' => null,
                'email' => 'neyamulkn@gmail.com',
                'phone' => '+8801711001001',
                'alternate_phone' => '+8801811001001',
                'whatsapp_number' => '+8801711001001',
                'preferred_contact_channel' => 'whatsapp',
                'preferred_language' => 'bn',
                'website' => null,
                'address' => 'House 22, Road 7, Dhanmondi',
                'city' => 'Dhaka',
                'zip_code' => '1209',
                'country' => 'Bangladesh',
                'contacts' => [
                    [
                        'name' => 'Neyamul Kobir',
                        'phone' => '+8801711001001',
                        'email' => 'neyamulkn@gmail.com',
                        'designation' => 'Primary Contact',
                    ],
                ],
                'emails' => ['neyamulkn@gmail.com'],
                'addresses' => [
                    [
                        'type' => 'home',
                        'address' => 'House 22, Road 7, Dhanmondi',
                        'city' => 'Dhaka',
                        'country' => 'Bangladesh',
                    ],
                ],
                'tags' => ['vip', 'repeat'],
                'customer_group' => 'vip',
                'source' => 'Facebook',
                'status' => 'active',
                'priority' => 'high',
                'assigned_to' => $staffId,
                'portal_enabled' => false,
                'date_of_birth' => now()->subYears(31)->toDateString(),
                'last_activity_at' => now()->subDays(2),
                'last_order_at' => now()->subMonths(1),
                'lifetime_value' => 145000,
                'created_by' => $staffId,
                'updated_by' => $staffId,
                'custom_fields' => [
                    'preferred_budget' => 'premium',
                    'contact_note' => 'Prefers WhatsApp updates after office hours.',
                ],
                'metadata' => [
                    'seeded' => true,
                    'profile_quality' => 'complete',
                ],
            ],
            [
                'customer_type' => 'corporate',
                'name' => 'Naveen Imports Ltd.',
                'company_name' => 'Naveen Imports Ltd.',
                'email' => 'purchase@naveenimports.example.com',
                'phone' => '+8809611002002',
                'alternate_phone' => '+8801911002002',
                'whatsapp_number' => '+8801911002002',
                'preferred_contact_channel' => 'email',
                'preferred_language' => 'en',
                'website' => 'https://naveenimports.example.com',
                'address' => 'Level 8, Commerce Tower, Agrabad',
                'city' => 'Dhaka',
                'zip_code' => '4100',
                'country' => 'Bangladesh',
                'contacts' => [
                    [
                        'name' => 'Imran Hossain',
                        'phone' => '+8801911002002',
                        'email' => 'imran@naveenimports.example.com',
                        'designation' => 'Procurement Manager',
                    ],
                    [
                        'name' => 'Rumana Sultana',
                        'phone' => '+8801811002002',
                        'email' => 'accounts@naveenimports.example.com',
                        'designation' => 'Accounts Lead',
                    ],
                ],
                'emails' => ['purchase@naveenimports.example.com', 'accounts@naveenimports.example.com'],
                'addresses' => [
                    [
                        'type' => 'office',
                        'address' => 'Level 8, Commerce Tower, Agrabad',
                        'city' => 'Chattogram',
                        'country' => 'Bangladesh',
                    ],
                    [
                        'type' => 'billing',
                        'address' => 'Finance Desk, Commerce Tower, Agrabad',
                        'city' => 'Chattogram',
                        'country' => 'Bangladesh',
                    ],
                ],
                'tags' => ['corporate', 'repeat'],
                'customer_group' => 'corporate',
                'source' => 'Website',
                'status' => 'active',
                'priority' => 'medium',
                'assigned_to' => $staffId,
                'portal_enabled' => true,
                'company_registration_no' => 'C-2024-01983',
                'tax_no' => 'BIN-004553298',
                'last_activity_at' => now()->subDays(5),
                'last_order_at' => now()->subWeeks(3),
                'lifetime_value' => 620000,
                'created_by' => $staffId,
                'updated_by' => $staffId,
                'custom_fields' => [
                    'contract_type' => 'annual',
                    'payment_terms' => 'net_15',
                ],
                'metadata' => [
                    'seeded' => true,
                    'profile_quality' => 'complete',
                ],
            ],
            [
                'customer_type' => 'agent',
                'name' => 'Skyline Retail Partner',
                'company_name' => 'Skyline Retail Partner',
                'email' => 'partner@skylineretail.example.com',
                'phone' => '+8801711003003',
                'alternate_phone' => '+8801811003003',
                'whatsapp_number' => '+8801711003003',
                'preferred_contact_channel' => 'phone',
                'preferred_language' => 'en',
                'website' => 'https://skylineretail.example.com',
                'address' => 'Suite 3B, Zindabazar',
                'city' => 'Sylhet',
                'zip_code' => '3100',
                'country' => 'Bangladesh',
                'contacts' => [
                    [
                        'name' => 'Tanvir Ahmed',
                        'phone' => '+8801711003003',
                        'email' => 'tanvir@skylineretail.example.com',
                        'designation' => 'Reseller Manager',
                    ],
                ],
                'emails' => ['partner@skylineretail.example.com'],
                'addresses' => [
                    [
                        'type' => 'office',
                        'address' => 'Suite 3B, Zindabazar',
                        'city' => 'Sylhet',
                        'country' => 'Bangladesh',
                    ],
                ],
                'tags' => ['agent', 'hot_lead'],
                'customer_group' => 'agent',
                'source' => 'Referral',
                'status' => 'active',
                'priority' => 'urgent',
                'assigned_to' => $staffId,
                'portal_enabled' => true,
                'company_registration_no' => 'AG-REG-230071',
                'tax_no' => 'TIN-987654321',
                'agent_license_no' => 'RSL-2026-0107',
                'last_activity_at' => now()->subDay(),
                'last_order_at' => now()->subDays(10),
                'lifetime_value' => 380000,
                'created_by' => $staffId,
                'updated_by' => $staffId,
                'custom_fields' => [
                    'commission_plan' => 'standard',
                    'market_area' => 'Sylhet division',
                ],
                'metadata' => [
                    'seeded' => true,
                    'profile_quality' => 'complete',
                ],
            ],
            [
                'customer_type' => 'individual',
                'name' => 'Michael Chen',
                'company_name' => null,
                'email' => 'michael.chen@example.com',
                'phone' => '+14155501004',
                'alternate_phone' => null,
                'whatsapp_number' => '+14155501004',
                'preferred_contact_channel' => 'email',
                'preferred_language' => 'en',
                'website' => null,
                'address' => '88 Market Street',
                'city' => 'San Francisco',
                'zip_code' => '94105',
                'country' => 'United States',
                'contacts' => [
                    [
                        'name' => 'Michael Chen',
                        'phone' => '+14155501004',
                        'email' => 'michael.chen@example.com',
                        'designation' => 'Primary Contact',
                    ],
                ],
                'emails' => ['michael.chen@example.com'],
                'addresses' => [
                    [
                        'type' => 'home',
                        'address' => '88 Market Street',
                        'city' => 'San Francisco',
                        'country' => 'United States',
                    ],
                ],
                'tags' => ['regular'],
                'customer_group' => 'regular',
                'source' => 'Google Ads',
                'status' => 'active',
                'priority' => 'medium',
                'assigned_to' => $staffId,
                'portal_enabled' => false,
                'date_of_birth' => now()->subYears(38)->toDateString(),
                'last_activity_at' => now()->subDays(12),
                'last_order_at' => null,
                'lifetime_value' => 0,
                'created_by' => $staffId,
                'updated_by' => $staffId,
                'custom_fields' => [
                    'lead_interest' => 'home appliances',
                ],
                'metadata' => [
                    'seeded' => true,
                    'profile_quality' => 'standard',
                ],
            ],
            [
                'customer_type' => 'company',
                'name' => 'Green Leaf Lifestyle',
                'company_name' => 'Green Leaf Lifestyle',
                'email' => 'info@greenleaflifestyle.example.com',
                'phone' => '+8809611005005',
                'alternate_phone' => '+8801811005005',
                'whatsapp_number' => '+8801811005005',
                'preferred_contact_channel' => 'whatsapp',
                'preferred_language' => 'bn',
                'website' => 'https://greenleaflifestyle.example.com',
                'address' => 'Ocean View Road, Kolatoli',
                'city' => 'Coxs Bazar',
                'zip_code' => '4700',
                'country' => 'Bangladesh',
                'contacts' => [
                    [
                        'name' => 'Sadia Karim',
                        'phone' => '+8801811005005',
                        'email' => 'sadia@greenleaflifestyle.example.com',
                        'designation' => 'Store Manager',
                    ],
                ],
                'emails' => ['info@greenleaflifestyle.example.com', 'sadia@greenleaflifestyle.example.com'],
                'addresses' => [
                    [
                        'type' => 'office',
                        'address' => 'Ocean View Road, Kolatoli',
                        'city' => 'Coxs Bazar',
                        'country' => 'Bangladesh',
                    ],
                ],
                'tags' => ['corporate'],
                'customer_group' => 'corporate',
                'source' => 'Phone',
                'status' => 'inactive',
                'priority' => 'low',
                'assigned_to' => $staffId,
                'portal_enabled' => false,
                'company_registration_no' => 'COX-COMP-9082',
                'tax_no' => 'BIN-784512309',
                'last_activity_at' => now()->subMonths(2),
                'last_order_at' => now()->subMonths(5),
                'lifetime_value' => 98000,
                'created_by' => $staffId,
                'updated_by' => $staffId,
                'custom_fields' => [
                    'reactivation_note' => 'Call before seasonal sale campaigns and restock offers.',
                ],
                'metadata' => [
                    'seeded' => true,
                    'profile_quality' => 'standard',
                ],
            ],
        ];
    }
}
