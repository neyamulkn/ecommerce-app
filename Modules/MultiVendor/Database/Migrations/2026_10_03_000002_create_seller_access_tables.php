<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('roles', function (Blueprint $table): void {
            $table->foreignId('seller_id')
                ->nullable()
                ->after('role_for')
                ->constrained('sellers')
                ->cascadeOnDelete();
            $table->index(['role_for', 'seller_id', 'is_active']);
        });

        Schema::create('seller_memberships', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('seller_id')->constrained('sellers')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('role_id')->constrained('roles')->restrictOnDelete();
            $table->string('job_title')->nullable();
            $table->string('status', 20)->default('active');
            $table->timestamps();

            $table->unique(['seller_id', 'user_id']);
            $table->index(['user_id', 'status']);
            $table->index(['seller_id', 'status', 'id']);
            $table->index('role_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('seller_memberships');

        Schema::table('roles', function (Blueprint $table): void {
            $table->dropIndex(['role_for', 'seller_id', 'is_active']);
            $table->dropConstrainedForeignId('seller_id');
        });
    }
};
