<?php

namespace Modules\Conversations\Channels\Data;

/**
 * Public profile details a channel is willing to tell us about a contact.
 */
class ContactProfile
{
    public function __construct(
        public readonly ?string $name = null,
        public readonly ?string $username = null,
        public readonly ?string $avatarUrl = null,
    ) {
    }

    public function isEmpty(): bool
    {
        return $this->name === null && $this->username === null && $this->avatarUrl === null;
    }

    /**
     * @return array<string, string>
     */
    public function toContactAttributes(): array
    {
        $displayName = $this->name ?: $this->username;

        return array_filter([
            'name' => $displayName,
            'display_name' => $displayName,
            'avatar_url' => $this->avatarUrl,
        ], fn (?string $value): bool => filled($value));
    }
}
