<?php

namespace Tests\Unit;

use App\Http\Requests\Installation\CreateAdministratorRequest;
use Illuminate\Support\Facades\Validator;
use Tests\TestCase;

class InstallationRequestValidationTest extends TestCase
{
    public function test_a_simple_six_character_administrator_password_is_allowed(): void
    {
        $validator = Validator::make([
            'name' => 'Site Administrator',
            'email' => 'admin@example.com',
            'password' => 'abc123',
            'password_confirmation' => 'abc123',
        ], (new CreateAdministratorRequest)->rules());

        $this->assertTrue($validator->passes(), $validator->errors()->toJson());
    }

    public function test_short_or_mismatched_administrator_passwords_are_rejected(): void
    {
        $shortPassword = Validator::make([
            'name' => 'Site Administrator',
            'email' => 'admin@example.com',
            'password' => '12345',
            'password_confirmation' => '12345',
        ], (new CreateAdministratorRequest)->rules());

        $mismatchedPassword = Validator::make([
            'name' => 'Site Administrator',
            'email' => 'admin@example.com',
            'password' => 'abc123',
            'password_confirmation' => 'different',
        ], (new CreateAdministratorRequest)->rules());

        $this->assertArrayHasKey('password', $shortPassword->errors()->toArray());
        $this->assertArrayHasKey('password', $mismatchedPassword->errors()->toArray());
    }
}
