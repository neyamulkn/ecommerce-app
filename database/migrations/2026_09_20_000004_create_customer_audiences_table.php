<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('customer_audiences', function (Blueprint $table): void {
            $table->id();
            $table->string('name', 150)->index();
            $table->text('description')->nullable();
            $table->string('type', 20)->default('dynamic')->index();
            $table->json('filters')->nullable();
            $table->unsignedInteger('rules_version')->default(1);
            $table->unsignedInteger('estimated_count')->default(0);
            $table->boolean('is_active')->default(true)->index();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['is_active', 'updated_at']);
        });

        Schema::create('customer_audience_members', function (Blueprint $table): void {
            $table->foreignId('audience_id')->constrained('customer_audiences')->cascadeOnDelete();
            $table->foreignId('customer_id')->constrained('customers')->cascadeOnDelete();
            $table->timestamps();

            $table->primary(['audience_id', 'customer_id']);
            $table->index(['customer_id', 'audience_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('customer_audience_members');
        Schema::dropIfExists('customer_audiences');
    }
};
