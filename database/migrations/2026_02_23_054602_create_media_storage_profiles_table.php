<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('media_storage_profiles', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique();
            $table->string('driver', 20)->index();
            $table->string('provider', 40)->nullable();
            $table->string('purpose', 20)->index();
            $table->text('configuration')->nullable();
            $table->string('base_url')->nullable();
            $table->boolean('is_default')->default(false)->index();
            $table->boolean('is_active')->default(true)->index();
            $table->boolean('is_read_only')->default(false);
            $table->timestamps();

            $table->index(['purpose', 'is_default', 'is_active'], 'media_profiles_default_idx');
        });

        $now = now();
        DB::table('media_storage_profiles')->insert([
            [
                'name' => 'Public local storage',
                'slug' => 'public-default',
                'driver' => 'public',
                'provider' => null,
                'purpose' => 'public',
                'configuration' => null,
                'base_url' => '/storage',
                'is_default' => true,
                'is_active' => true,
                'is_read_only' => false,
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'name' => 'Private local storage',
                'slug' => 'private-default',
                'driver' => 'local',
                'provider' => null,
                'purpose' => 'private',
                'configuration' => null,
                'base_url' => '/private-media',
                'is_default' => true,
                'is_active' => true,
                'is_read_only' => false,
                'created_at' => $now,
                'updated_at' => $now,
            ],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('media_storage_profiles');
    }
};
