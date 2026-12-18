<?php

namespace Modules\CRM\Database\Seeders;

use App\Models\ActivityTimeline;
use App\Models\Customer;
use App\Models\User;
use App\Services\CurrencyService;
use App\Support\UniqueIdGenerator;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Modules\CRM\Models\CrmLead;

class LeadSeeder extends Seeder
{
    private const TIMELINE_KEYS = [
        'demo-created',
        'demo-status',
        'demo-follow-up',
    ];

    public function run(): void
    {
        $currency = app(CurrencyService::class)->defaultCode();
        DB::transaction(function () use ($currency): void {
            $staffIds = $this->staffIds();
            $ownerId = $this->ownerId($staffIds);
            $customers = $this->demoCustomers();
            $leads = $this->leads();

            CrmLead::withTrashed()
                ->whereIn('email', array_column($leads, 'email'))
                ->forceDelete();

            foreach ($leads as $index => $row) {
                $customer = filled($row['customer_email'] ?? null) ? $customers->get($row['customer_email']) : null;
                $seedKey = $row['seed_key'];

                unset($row['customer_email'], $row['seed_key']);

                CrmLead::query()->create([
                    ...$row,
                    'lead_code' => $this->nextLeadCode(),
                    'customer_id' => $customer?->id,
                    'assigned_to' => $this->staffId($staffIds, $index),
                    'created_by' => $ownerId,
                    'updated_by' => $ownerId,
                    'custom_fields' => [
                        'demo_persona' => 'ecommerce_crm',
                        'preferred_contact_window' => $index % 2 === 0 ? 'morning' : 'afternoon',
                        'preferred_currency' => $currency,
                    ],
                    'metadata' => [
                        'seeded' => true,
                        'demo' => true,
                        'seed_key' => $seedKey,
                    ],
                ]);
            }

            $this->seedTimelineActivities($ownerId);
        });
    }

    private function seedTimelineActivities(?int $userId): void
    {
        if (! DB::getSchemaBuilder()->hasTable('activity_timelines')) {
            return;
        }

        CrmLead::query()
            ->whereIn('metadata->seed_key', [
                'home-appliance-bundle',
                'corporate-gift-order',
                'reseller-wholesale-stock',
                'wedding-gift-set-converted',
                'office-furniture-lost',
            ])
            ->orderBy('id')
            ->get()
            ->each(function (CrmLead $lead, int $index) use ($userId): void {
                $items = [
                    [
                        'module_key' => 'crm',
                        'user_id' => $lead->created_by ?: $userId,
                        'group' => 'lead',
                        'type' => 'lead_created',
                        'key' => 'demo-created',
                        'event_key' => 'crm.lead_created',
                        'title' => 'Lead Created',
                        'description' => "{$lead->name} was captured from {$lead->source}.",
                        'data' => [
                            'seeded' => true,
                            'lead_code' => $lead->lead_code,
                            'source' => $lead->source,
                            'interested_module' => $lead->interested_module,
                            'deal_value' => (float) $lead->estimated_deal_value,
                        ],
                        'icon' => 'UserPlus',
                        'color' => 'sky',
                        'created_at' => now()->subDays(5)->addHours($index),
                    ],
                    [
                        'module_key' => 'crm',
                        'user_id' => $lead->assigned_to ?: $userId,
                        'group' => 'status',
                        'type' => 'status_updated',
                        'key' => 'demo-status',
                        'event_key' => 'crm.status_updated',
                        'title' => 'Lead Status Updated',
                        'description' => "Lead moved to {$lead->status}.",
                        'data' => [
                            'seeded' => true,
                            'status' => $lead->status,
                            'priority' => $lead->priority,
                            'quality_rating' => $lead->quality_rating,
                        ],
                        'icon' => 'CheckCircle2',
                        'color' => $this->statusColor($lead->status),
                        'created_at' => now()->subDays(3)->addHours($index),
                    ],
                ];

                if ($lead->follow_up_at) {
                    $items[] = [
                        'module_key' => 'crm',
                        'user_id' => $lead->assigned_to ?: $userId,
                        'group' => 'follow_up',
                        'type' => 'follow_up_scheduled',
                        'key' => 'demo-follow-up',
                        'event_key' => 'crm.follow_up_scheduled',
                        'title' => 'Follow-Up Scheduled',
                        'description' => "Next contact is planned for {$lead->follow_up_at->format('M d, Y h:i A')}.",
                        'data' => [
                            'seeded' => true,
                            'follow_up_at' => $lead->follow_up_at->toIso8601String(),
                            'last_contacted_at' => $lead->last_contacted_at?->toIso8601String(),
                        ],
                        'icon' => 'CalendarClock',
                        'color' => 'indigo',
                        'created_at' => now()->subDay()->addHours($index),
                    ];
                }

                $this->replaceTimeline($lead, $items);
            });
    }

    private function replaceTimeline(CrmLead $lead, array $items): void
    {
        ActivityTimeline::query()
            ->where('subject_type', $lead->getMorphClass())
            ->where('subject_id', $lead->getKey())
            ->whereIn('key', self::TIMELINE_KEYS)
            ->delete();

        foreach ($items as $item) {
            $createdAt = $item['created_at'] ?? now();
            unset($item['created_at']);

            ActivityTimeline::query()->create([
                ...$item,
                'subject_type' => $lead->getMorphClass(),
                'subject_id' => $lead->getKey(),
                'visibility' => ActivityTimeline::VISIBILITY_INTERNAL,
            ])->forceFill([
                'created_at' => $createdAt,
                'updated_at' => $createdAt,
            ])->saveQuietly();
        }
    }

    private function statusColor(?string $status): string
    {
        return match ($status) {
            'converted' => 'emerald',
            'lost' => 'red',
            'new' => 'amber',
            'qualified', 'proposal_sent', 'negotiation' => 'indigo',
            default => 'sky',
        };
    }

    private function staffIds(): array
    {
        $ids = User::query()
            ->where('user_type', 'admin')
            ->orderBy('id')
            ->pluck('id')
            ->all();

        if ($ids !== []) {
            return $ids;
        }

        return User::query()
            ->orderBy('id')
            ->pluck('id')
            ->all();
    }

    private function ownerId(array $staffIds): ?int
    {
        return $staffIds[0] ?? null;
    }

    private function staffId(array $staffIds, int $index): ?int
    {
        if ($staffIds === []) {
            return null;
        }

        return $staffIds[$index % count($staffIds)];
    }

    private function nextLeadCode(): string
    {
        return UniqueIdGenerator::generate(
            table: 'crm_leads',
            column: 'lead_code',
            prefix: 'LEAD-',
            length: 6,
            module: 'crm',
        );
    }

    private function demoCustomers()
    {
        return Customer::query()
            ->whereIn('email', [
                'neyamulkn@gmail.com',
                'purchase@naveenimports.example.com',
                'partner@skylineretail.example.com',
                'michael.chen@example.com',
                'info@greenleaflifestyle.example.com',
            ])
            ->get()
            ->keyBy('email');
    }

    private function leads(): array
    {
        return [
            [
                'seed_key' => 'home-appliance-bundle',
                'customer_email' => 'neyamulkn@gmail.com',
                'name' => 'Neyamul Kobir',
                'company_name' => null,
                'email' => 'neyamulkn@gmail.com',
                'phone' => '+8801711001001',
                'country' => 'Bangladesh',
                'state' => 'Dhaka Division',
                'city' => 'Dhaka',
                'address' => 'House 22, Road 7, Dhanmondi',
                'source' => 'facebook',
                'status' => 'new',
                'sort_order' => 10,
                'priority' => 'high',
                'subject' => 'Kitchen appliance bundle for new home',
                'description' => 'Looking for a blender, microwave, and rice cooker bundle with home delivery and installation support.',
                'tags' => ['hot_lead', 'vip'],
                'lead_score' => 82,
                'quality_rating' => 'hot',
                'interested_module' => 'product_inquiry',
                'estimated_deal_value' => 185000,
                'expected_closing_date' => now()->addDays(12)->toDateString(),
                'follow_up_at' => now()->addDay()->setTime(11, 30),
                'last_contacted_at' => now()->subHours(6),
            ],
            [
                'seed_key' => 'corporate-gift-order',
                'customer_email' => 'purchase@naveenimports.example.com',
                'name' => 'Naveen Imports Ltd.',
                'company_name' => 'Naveen Imports Ltd.',
                'email' => 'purchase@naveenimports.example.com',
                'phone' => '+8809611002002',
                'country' => 'Bangladesh',
                'state' => 'Chattogram Division',
                'city' => 'Chattogram',
                'address' => 'Level 8, Commerce Tower, Agrabad',
                'source' => 'website',
                'status' => 'contacted',
                'sort_order' => 20,
                'priority' => 'medium',
                'subject' => 'Corporate gift order for 120 employees',
                'description' => 'Corporate team requires branded gift boxes, bulk pricing, and split delivery to two offices.',
                'tags' => ['corporate', 'repeat'],
                'lead_score' => 76,
                'quality_rating' => 'warm',
                'interested_module' => 'bulk_order',
                'estimated_deal_value' => 320000,
                'expected_closing_date' => now()->addDays(18)->toDateString(),
                'follow_up_at' => now()->addDays(2)->setTime(15, 0),
                'last_contacted_at' => now()->subDay(),
            ],
            [
                'seed_key' => 'reseller-wholesale-stock',
                'customer_email' => 'partner@skylineretail.example.com',
                'name' => 'Skyline Retail Partner',
                'company_name' => 'Skyline Retail Partner',
                'email' => 'partner@skylineretail.example.com',
                'phone' => '+8801711003003',
                'country' => 'Bangladesh',
                'state' => 'Sylhet Division',
                'city' => 'Sylhet',
                'address' => 'Suite 3B, Zindabazar',
                'source' => 'referral',
                'status' => 'qualified',
                'sort_order' => 30,
                'priority' => 'urgent',
                'subject' => 'Reseller wholesale stock request',
                'description' => 'Reseller wants wholesale rates for 300 units of fast-moving electronics accessories before the Eid sale.',
                'tags' => ['agent', 'hot_lead'],
                'lead_score' => 91,
                'quality_rating' => 'hot',
                'interested_module' => 'wholesale',
                'estimated_deal_value' => 540000,
                'expected_closing_date' => now()->addDays(9)->toDateString(),
                'follow_up_at' => now()->addHours(4),
                'last_contacted_at' => now()->subHours(2),
            ],
            [
                'seed_key' => 'international-craft-export',
                'customer_email' => 'michael.chen@example.com',
                'name' => 'Michael Chen',
                'company_name' => null,
                'email' => 'michael.chen@example.com',
                'phone' => '+14155501004',
                'country' => 'United States',
                'state' => 'California',
                'city' => 'San Francisco',
                'address' => '88 Market Street',
                'source' => 'website',
                'status' => 'proposal_sent',
                'sort_order' => 40,
                'priority' => 'medium',
                'subject' => 'Handicraft export quotation',
                'description' => 'International buyer requested a quotation for jute and nakshi kantha products with overseas shipping.',
                'tags' => ['regular'],
                'lead_score' => 68,
                'quality_rating' => 'warm',
                'interested_module' => 'bulk_order',
                'estimated_deal_value' => 410000,
                'expected_closing_date' => now()->addDays(21)->toDateString(),
                'follow_up_at' => now()->addDays(3)->setTime(10, 0),
                'last_contacted_at' => now()->subDays(2),
            ],
            [
                'seed_key' => 'seasonal-bulk-restock',
                'customer_email' => 'info@greenleaflifestyle.example.com',
                'name' => 'Green Leaf Lifestyle',
                'company_name' => 'Green Leaf Lifestyle',
                'email' => 'info@greenleaflifestyle.example.com',
                'phone' => '+8809611005005',
                'country' => 'Bangladesh',
                'state' => 'Chattogram Division',
                'city' => 'Coxs Bazar',
                'address' => 'Ocean View Road, Kolatoli',
                'source' => 'phone',
                'status' => 'negotiation',
                'sort_order' => 50,
                'priority' => 'high',
                'subject' => 'Seasonal bulk restock for retail outlet',
                'description' => 'Needs monthly wholesale pricing on home decor and lifestyle items for the peak season.',
                'tags' => ['corporate'],
                'lead_score' => 74,
                'quality_rating' => 'warm',
                'interested_module' => 'wholesale',
                'estimated_deal_value' => 275000,
                'expected_closing_date' => now()->addDays(14)->toDateString(),
                'follow_up_at' => now()->addDay()->setTime(16, 0),
                'last_contacted_at' => now()->subHours(18),
            ],
            [
                'seed_key' => 'wedding-gift-set-converted',
                'customer_email' => null,
                'name' => 'Farhana Rahman',
                'company_name' => null,
                'email' => 'farhana.rahman@example.com',
                'phone' => '+8801711556606',
                'country' => 'Bangladesh',
                'state' => 'Dhaka Division',
                'city' => 'Dhaka',
                'address' => 'Flat 6A, Banani DOHS',
                'source' => 'walk_in',
                'status' => 'converted',
                'sort_order' => 10,
                'priority' => 'high',
                'subject' => 'Wedding gift set order',
                'description' => 'Converted after final gift set selection and advance payment confirmation.',
                'tags' => ['vip'],
                'lead_score' => 88,
                'quality_rating' => 'hot',
                'interested_module' => 'product_inquiry',
                'estimated_deal_value' => 225000,
                'expected_closing_date' => now()->subDays(2)->toDateString(),
                'follow_up_at' => now()->subDays(3),
                'last_contacted_at' => now()->subDays(2),
                'converted_at' => now()->subDays(2),
            ],
            [
                'seed_key' => 'office-furniture-lost',
                'customer_email' => null,
                'name' => 'Arif Trading',
                'company_name' => 'Arif Trading',
                'email' => 'admin@ariftrading.example.com',
                'phone' => '+8801811777707',
                'country' => 'Bangladesh',
                'state' => 'Dhaka Division',
                'city' => 'Narayanganj',
                'address' => 'BSCIC Industrial Area, Fatullah',
                'source' => 'agent',
                'status' => 'lost',
                'sort_order' => 10,
                'priority' => 'low',
                'subject' => 'Office furniture bulk order',
                'description' => 'Lost because customer selected a cheaper provider.',
                'tags' => ['corporate'],
                'lead_score' => 35,
                'quality_rating' => 'cold',
                'interested_module' => 'bulk_order',
                'estimated_deal_value' => 160000,
                'expected_closing_date' => now()->subDays(7)->toDateString(),
                'follow_up_at' => now()->subDays(8),
                'last_contacted_at' => now()->subDays(9),
                'lost_at' => now()->subDays(6),
                'lost_reason' => 'price',
                'lost_reason_note' => 'Competitor offered a lower unit price with free delivery.',
            ],
            [
                'seed_key' => 'custom-print-consultation',
                'customer_email' => null,
                'name' => 'Sabrina Chowdhury',
                'company_name' => null,
                'email' => 'sabrina.chowdhury@example.com',
                'phone' => '+8801911888808',
                'country' => 'Bangladesh',
                'state' => 'Dhaka Division',
                'city' => 'Dhaka',
                'address' => 'Road 11, Sector 4, Uttara',
                'source' => 'facebook',
                'status' => 'qualified',
                'sort_order' => 20,
                'priority' => 'medium',
                'subject' => 'Custom printed apparel consultation',
                'description' => 'Needs fabric samples, size chart, and minimum order quantity for custom printed T-shirts.',
                'tags' => ['hot_lead'],
                'lead_score' => 64,
                'quality_rating' => 'warm',
                'interested_module' => 'custom_order',
                'estimated_deal_value' => 95000,
                'expected_closing_date' => now()->addDays(25)->toDateString(),
                'follow_up_at' => now()->addDays(4)->setTime(12, 0),
                'last_contacted_at' => now()->subDays(1),
            ],
            [
                'seed_key' => 'staff-eid-gift-hampers',
                'customer_email' => null,
                'name' => 'Bengal Logistics',
                'company_name' => 'Bengal Logistics',
                'email' => 'hr@bengallogistics.example.com',
                'phone' => '+8809611999909',
                'country' => 'Bangladesh',
                'state' => 'Dhaka Division',
                'city' => 'Gazipur',
                'address' => 'Plot 14, Joydebpur Road, Gazipur Sadar',
                'source' => 'phone',
                'status' => 'contacted',
                'sort_order' => 10,
                'priority' => 'medium',
                'subject' => 'Staff Eid gift hampers',
                'description' => 'Initial phone request for 80 gift hampers, waiting for HR manager confirmation.',
                'tags' => ['corporate'],
                'lead_score' => 52,
                'quality_rating' => 'warm',
                'interested_module' => 'bulk_order',
                'estimated_deal_value' => 205000,
                'expected_closing_date' => now()->addDays(30)->toDateString(),
                'follow_up_at' => now()->addDays(2)->setTime(13, 30),
                'last_contacted_at' => null,
            ],
        ];
    }
}
