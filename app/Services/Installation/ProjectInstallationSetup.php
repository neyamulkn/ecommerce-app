<?php

namespace App\Services\Installation;

interface ProjectInstallationSetup
{
    /** @param array<string, mixed> $admin @param array<string, mixed> $state */
    public function configure(array $admin, array $state): void;

    public function preparePublicStorage(): void;

    public function demoSeeder(): string;
}
