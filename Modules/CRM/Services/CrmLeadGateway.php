<?php

namespace Modules\CRM\Services;

use App\Contracts\Integrations\LeadGateway;
use App\Support\UniqueIdGenerator;
use Modules\CRM\Models\CrmLead;

class CrmLeadGateway implements LeadGateway
{
    public function available(): bool
    {
        return true;
    }

    public function create(array $attributes): array
    {
        $lead = CrmLead::query()->create([
            'lead_code' => UniqueIdGenerator::generate(
                table: 'crm_leads',
                column: 'lead_code',
                prefix: 'LEAD-',
                length: 6,
                module: 'crm',
            ),
            ...$attributes,
        ]);

        return $this->summary($lead);
    }

    public function find(int $leadId): ?array
    {
        $lead = CrmLead::query()->find($leadId);

        return $lead ? $this->summary($lead) : null;
    }

    public function findByPhoneCandidates(array $candidates, string $suffix = '', int $limit = 100): array
    {
        if ($candidates === [] && $suffix === '') {
            return [];
        }

        return CrmLead::query()
            ->where(function ($query) use ($candidates, $suffix): void {
                if ($candidates !== []) {
                    $query->whereIn('phone', $candidates);
                }

                if ($suffix !== '') {
                    $query->orWhere('phone', 'like', '%'.$suffix.'%');
                }
            })
            ->limit($limit)
            ->get()
            ->map(fn (CrmLead $lead): array => $this->summary($lead))
            ->all();
    }

    public function search(string $term, int $limit = 10): array
    {
        return CrmLead::query()
            ->where(function ($query) use ($term): void {
                $query->where('name', 'like', "%{$term}%")
                    ->orWhere('phone', 'like', "%{$term}%")
                    ->orWhere('lead_code', 'like', "%{$term}%");
            })
            ->limit($limit)
            ->get()
            ->map(fn (CrmLead $lead): array => $this->summary($lead))
            ->all();
    }

    public function addPrivateNote(int $leadId, string $note, ?int $userId = null, mixed $contactedAt = null): bool
    {
        $lead = CrmLead::query()->find($leadId);
        if (! $lead) {
            return false;
        }

        $lead->notes()->create([
            'note' => $note,
            'is_private' => true,
            'created_by' => $userId,
            'updated_by' => $userId,
        ]);

        if ($contactedAt !== null) {
            $lead->update(['last_contacted_at' => $contactedAt]);
        }

        return true;
    }

    private function summary(CrmLead $lead): array
    {
        return [
            'id' => $lead->id,
            'lead_code' => $lead->lead_code,
            'name' => $lead->name,
            'phone' => $lead->phone,
            'status' => $lead->status,
        ];
    }
}
