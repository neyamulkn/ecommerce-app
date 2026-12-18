<?php

namespace App\Services\Communication\Contracts;

interface CommunicationProvider
{
    /** Stored on the account as `provider`; never change it once released. */
    public function key(): string;

    public function label(): string;

    public function description(): string;

    /** Where the admin finds the credentials in the provider's dashboard; null when not useful. */
    public function docsUrl(): ?string;

    /** @return array<int, array<string, mixed>> built with ProviderField */
    public function fields(): array;

    /** Checks the credentials without sending a message. Throws when they do not work. */
    public function verify(array $config): void;
}
