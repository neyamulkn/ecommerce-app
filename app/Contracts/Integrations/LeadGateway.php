<?php

namespace App\Contracts\Integrations;

interface LeadGateway
{
    public function available(): bool;

    public function create(array $attributes): array;

    public function find(int $leadId): ?array;

    public function findByPhoneCandidates(array $candidates, string $suffix = '', int $limit = 100): array;

    public function search(string $term, int $limit = 10): array;

    public function addPrivateNote(int $leadId, string $note, ?int $userId = null, mixed $contactedAt = null): bool;
}
