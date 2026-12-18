<?php

namespace Tests\Unit;

use App\Support\Runtime\RuntimeEndpointGuard;
use RuntimeException;
use Tests\TestCase;

class RuntimeEndpointGuardTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        $this->app->detectEnvironment(fn (): string => 'production');
    }

    public function test_https_and_reserved_local_development_urls_are_allowed(): void
    {
        $guard = new RuntimeEndpointGuard;

        $guard->ensureAllowed('https://portal.example.com/api', 'portal');
        $guard->ensureAllowed('http://egenslab-portals.test/api', 'portal');
        $guard->ensureAllowed('http://localhost:8000/api', 'portal');
        $guard->ensureAllowed('http://127.0.0.1/api', 'portal');

        $this->addToAssertionCount(4);
    }

    public function test_public_http_urls_are_rejected_in_production(): void
    {
        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('must use HTTPS in production');

        (new RuntimeEndpointGuard)->ensureAllowed('http://portal.example.com/api', 'portal');
    }
}
