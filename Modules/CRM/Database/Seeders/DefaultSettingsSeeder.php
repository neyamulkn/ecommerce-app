<?php

namespace Modules\CRM\Database\Seeders;

use App\Models\SettingOption;
use Illuminate\Database\Seeder;
use Modules\CRM\Models\CrmPipelineStage;
use Modules\CRM\Services\CrmFollowUpStatusService;

class DefaultSettingsSeeder extends Seeder
{
    public function run(): void
    {

        // Pipeline stages are the source for lead status and Kanban columns.
        $stages = [
            ['key' => 'new', 'name' => 'New', 'color' => '#2563eb', 'is_default' => true],
            ['key' => 'contacted', 'name' => 'Contacted', 'color' => '#0891b2'],
            ['key' => 'qualified', 'name' => 'Qualified', 'color' => '#16a34a'],
            ['key' => 'proposal_sent', 'name' => 'Proposal Sent', 'color' => '#ca8a04'],
            ['key' => 'negotiation', 'name' => 'Negotiation', 'color' => '#ea580c'],
            ['key' => 'converted', 'name' => 'Converted', 'color' => '#059669', 'is_won' => true],
            ['key' => 'lost', 'name' => 'Lost', 'color' => '#dc2626', 'is_lost' => true],
        ];

        foreach ($stages as $index => $stage) {
            CrmPipelineStage::query()->updateOrCreate(
                ['entity_type' => 'lead', 'key' => $stage['key']],
                [
                    'name' => $stage['name'],
                    'color' => $stage['color'],
                    'is_default' => $stage['is_default'] ?? $index === 0,
                    'is_won' => $stage['is_won'] ?? false,
                    'is_lost' => $stage['is_lost'] ?? false,
                    'sort_order' => $index + 1,
                    'metadata' => [],
                ]
            );
        }

        $defaultSettingOptions = [
            'lead_sources' => [
                ['key' => 'website', 'name' => 'Website', 'color' => '#2563eb'],
                ['key' => 'phone', 'name' => 'Phone', 'color' => '#0891b2'],
                ['key' => 'facebook', 'name' => 'Facebook', 'color' => '#1d4ed8', 'is_default' => true],
                ['key' => 'walk_in', 'name' => 'Walk In', 'color' => '#0f766e'],
                ['key' => 'referral', 'name' => 'Referral', 'color' => '#7c3aed'],
                ['key' => 'marketplace', 'name' => 'Marketplace', 'color' => '#ea580c'],
            ],
            'interested_services' => [
                ['key' => 'product_inquiry', 'name' => 'Product Inquiry', 'color' => '#2563eb', 'is_default' => true],
                ['key' => 'bulk_order', 'name' => 'Bulk Order', 'color' => '#16a34a'],
                ['key' => 'wholesale', 'name' => 'Wholesale', 'color' => '#9333ea'],
                ['key' => 'custom_order', 'name' => 'Custom Order', 'color' => '#4f46e5'],
                ['key' => 'after_sales', 'name' => 'After-sales Support', 'color' => '#0f766e'],
            ],
            'follow_up_statuses' => [
                [
                    'key' => 'pending',
                    'name' => 'Pending',
                    'color' => '#ca8a04',
                    'is_default' => true,
                    'metadata' => $this->followUpMetadata(CrmFollowUpStatusService::BEHAVIOR_OPEN),
                ],
                [
                    'key' => 'contacted',
                    'name' => 'Contacted',
                    'color' => '#2563eb',
                    'metadata' => $this->followUpMetadata(CrmFollowUpStatusService::BEHAVIOR_CONTACTED),
                ],
                ...CrmFollowUpStatusService::CONTACT_OUTCOMES,
                [
                    'key' => 'completed',
                    'name' => 'Completed',
                    'color' => '#059669',
                    'metadata' => $this->followUpMetadata(CrmFollowUpStatusService::BEHAVIOR_FINAL, 'successful'),
                ],
                [
                    'key' => 'missed',
                    'name' => 'Missed',
                    'color' => '#dc2626',
                    'metadata' => $this->followUpMetadata(CrmFollowUpStatusService::BEHAVIOR_FINAL, 'unsuccessful', true),
                ],
                [
                    'key' => 'cancelled',
                    'name' => 'Cancelled',
                    'color' => '#64748b',
                    'metadata' => $this->followUpMetadata(CrmFollowUpStatusService::BEHAVIOR_FINAL, 'unsuccessful'),
                ],
            ],
            'follow_up_types' => [
                ['key' => 'call', 'name' => 'Call', 'color' => '#0891b2', 'is_default' => true],
                ['key' => 'email', 'name' => 'Email', 'color' => '#2563eb'],
                ['key' => 'whatsapp', 'name' => 'WhatsApp', 'color' => '#16a34a'],
                ['key' => 'meeting', 'name' => 'Meeting', 'color' => '#7c3aed'],
            ],
            'document_types' => [
                ['key' => 'passport', 'name' => 'Passport', 'color' => '#2563eb', 'is_default' => true],
                ['key' => 'nid', 'name' => 'NID', 'color' => '#0f766e'],
                ['key' => 'company', 'name' => 'Company', 'color' => '#7c3aed'],
                ['key' => 'general', 'name' => 'General', 'color' => '#64748b'],
                ['key' => 'other', 'name' => 'Other', 'color' => '#0891b2'],
            ],
        ];

        foreach ($defaultSettingOptions as $group => $options) {
            foreach (array_values($options) as $index => $option) {
                SettingOption::query()->updateOrCreate(
                    [
                        'module' => 'crm',
                        'group' => $group,
                        'key' => $option['key'],
                    ],
                    [
                        'name' => $option['name'],
                        'color' => $option['color'] ?? '#64748b',
                        'is_default' => $option['is_default'] ?? false,
                        'is_system' => $option['is_system'] ?? false,
                        'is_active' => $option['is_active'] ?? true,
                        'sort_order' => $option['sort_order'] ?? $index + 1,
                        'metadata' => $option['metadata'] ?? null,
                    ]
                );
            }
        }
    }

    private function followUpMetadata(string $behavior, ?string $resultType = null, bool $suggestNextFollowUp = false): array
    {
        return array_filter([
            'follow_up_behavior' => $behavior,
            'follow_up_result_type' => $resultType,
            'suggest_next_follow_up' => $suggestNextFollowUp,
        ], fn (mixed $value): bool => $value !== null);
    }
}
