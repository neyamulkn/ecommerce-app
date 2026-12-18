<?php

namespace Database\Seeders;

use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

/**
 * Local development only: a super admin to sign in with after `migrate:fresh --seed`.
 * Credentials come from DEMO_ADMIN_EMAIL / DEMO_ADMIN_PASSWORD in .env; nothing runs without them
 * or outside the local environment.
 */
class DemoAdminSeeder extends Seeder
{
    public function run(): void
    {
        $email = (string) env('DEMO_ADMIN_EMAIL', '');
        $password = (string) env('DEMO_ADMIN_PASSWORD', '');

        if (! app()->environment('local') || $email === '' || $password === '') {
            return;
        }

        $user = User::query()->updateOrCreate(['email' => $email], [
            'name' => 'Demo Admin',
            'username' => 'demo-admin',
            'password' => Hash::make($password),
            'user_type' => 'admin',
            'status' => 'active',
        ]);

        $role = Role::query()->where('slug', 'super-admin')->first();

        if ($role) {
            $user->roles()->syncWithoutDetaching([$role->id]);
        }
    }
}
