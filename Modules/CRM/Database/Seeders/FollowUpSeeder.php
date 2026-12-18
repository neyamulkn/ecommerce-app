<?php

namespace Modules\CRM\Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Modules\CRM\Models\CrmFollowUp;
use Modules\CRM\Models\CrmLead;

class FollowUpSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            $staffIds = $this->staffIds();
            $ownerId = $this->ownerId($staffIds);
            $leads = $this->demoLeads();
            $leadIds = collect($leads)->pluck('id')->filter()->values()->all();

            if ($leadIds !== []) {
                CrmFollowUp::query()
                    ->withTrashed()
                    ->where('related_type', CrmLead::class)
                    ->whereIn('related_id', $leadIds)
                    ->whereJsonContains('metadata->demo', true)
                    ->forceDelete();
            }

            $rows = [
                ['call', '1001', now()->addDay()->setTime(11, 30), 'pending', null],
                ['email', '1002', now()->addDays(2)->setTime(15, 0), 'pending', null],
                ['whatsapp', '1003', now()->addHours(4), 'contacted', 'Agent confirmed approximate room count.'],
                ['meeting', '1004', now()->addDays(3)->setTime(10, 0), 'pending', null],
                ['call', '1005', now()->subDay()->setTime(16, 0), 'missed', 'Client was unavailable, call again tomorrow.'],
                ['email', '1006', now()->subDays(2), 'completed', 'Final quote accepted and handover task created.'],
                ['call', '1007', now()->subDays(6), 'completed', 'Customer confirmed lost due to price.'],
                ['whatsapp', '1008', now()->addDays(4)->setTime(12, 0), 'pending', null],
            ];

            foreach ($rows as $index => [$type, $leadCode, $followUpAt, $status, $result]) {
                $lead = $leads[$leadCode] ?? null;

                if (! $lead) {
                    continue;
                }

                CrmFollowUp::query()->updateOrCreate(
                    [
                        'follow_up_type' => $type,
                        'related_type' => CrmLead::class,
                        'related_id' => $lead->id,
                        'follow_up_at' => $followUpAt,
                    ],
                    [
                        'status' => $status,
                        'result' => $result,
                        'completed_at' => in_array($status, ['completed', 'missed', 'cancelled'], true)
                            ? $followUpAt
                            : null,
                        'next_follow_up_at' => in_array($status, ['pending', 'missed'], true) ? $followUpAt->copy()->addDays(2) : null,
                        'remind_at' => in_array($status, ['pending', 'missed'], true) ? $followUpAt->copy()->subHour() : null,
                        'assigned_to' => $this->staffId($staffIds, $index),
                        'created_by' => $ownerId,
                        'updated_by' => $ownerId,
                        'metadata' => ['seeded' => true, 'demo' => true],
                    ]
                );
            }
        });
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

    private function demoLeads(): array
    {
        return CrmLead::query()
            ->whereIn('lead_code', [
                '1001',
                '1002',
                '1003',
                '1004',
                '1005',
                '1006',
                '1007',
                '1008',
                '1009',
            ])
            ->get()
            ->keyBy('lead_code')
            ->all();
    }
}
