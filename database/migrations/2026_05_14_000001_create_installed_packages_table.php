<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('installed_packages', function (Blueprint $table) {
            $table->id();
            $table->string('package_type', 20)->index();
            $table->string('slug')->unique();
            $table->string('name');
            $table->string('version', 50)->default('1.0.0');
            $table->string('provider')->nullable();
            $table->string('status', 30)->default('disabled')->index();
            $table->string('scope', 30)->default('global')->index();
            $table->string('module_slug')->nullable()->index();
            $table->string('type', 50)->nullable()->index();
            $table->string('source', 30)->default('local')->index();
            $table->unsignedInteger('sort_order')->default(0)->index();
            $table->json('dependencies')->nullable();
            $table->json('metadata')->nullable();
            $table->json('settings')->nullable();
            $table->string('entitlement_status', 30)->nullable()->index();
            $table->timestamp('entitled_until')->nullable()->index();
            $table->timestamp('entitlement_last_verified_at')->nullable();
            $table->timestamp('installed_at')->nullable();
            $table->timestamp('enabled_at')->nullable();
            $table->timestamp('disabled_at')->nullable();
            $table->timestamp('uninstalled_at')->nullable();
            $table->timestamp('last_updated_at')->nullable();
            $table->timestamps();

            $table->index(['package_type', 'status']);
            $table->index(['status', 'sort_order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('installed_packages');
    }
};
