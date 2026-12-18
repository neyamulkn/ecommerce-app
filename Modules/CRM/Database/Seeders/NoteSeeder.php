<?php

namespace Modules\CRM\Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Modules\CRM\Models\CrmLead;
use Modules\CRM\Models\CrmNote;

class NoteSeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            $ownerId = $this->ownerId($this->staffIds());
            $leads = $this->demoLeads();

            $rows = [
                ['1001', 'Customer prefers weekend delivery and wants installation scheduled with the appliance bundle.', true],
                ['1003', 'High value partner opportunity. Keep manager informed before discount approval.', true],
                ['1005', 'Negotiation is sensitive to product quality and the replacement policy for damaged items.', false],
                ['1007', 'Lost due to price. Keep for future low-cost campaign.', false],
            ];

            foreach ($rows as [$leadCode, $note, $pinned]) {
                $lead = $leads[$leadCode] ?? null;

                if (! $lead) {
                    continue;
                }

                CrmNote::query()->updateOrCreate(
                    [
                        'related_type' => CrmLead::class,
                        'related_id' => $lead->id,
                        'note' => $note,
                    ],
                    [
                        'is_private' => false,
                        'is_pinned' => $pinned,
                        'created_by' => $ownerId,
                        'updated_by' => $ownerId,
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
