<?php

namespace App\Services\Integrations;

use App\Contracts\Integrations\LeadGateway;

class NullLeadGateway implements LeadGateway
{
    public function available(): bool
    {
        return false;
    }

    public function create(array $attributes): array
    {
        return [];
    }

    public function find(int $leadId): ?array
    {
        return null;
    }

    public function findByPhoneCandidates(array $candidates, string $suffix = '', int $limit = 100): array
    {
        return [];
    }

    public function search(string $term, int $limit = 10): array
    {
        return [];
    }

    public function addPrivateNote(int $leadId, string $note, ?int $userId = null, mixed $contactedAt = null): bool
    {
        return false;
    }
}
