<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('crm_communications', function (Blueprint $table): void {
            $table->id();
            $table->nullableMorphs('related');
            $table->string('channel')->default('internal_note')->index();
            $table->string('direction')->default('outbound')->index();
            $table->string('subject')->nullable();
            $table->text('message')->nullable();
            $table->string('contact_value')->nullable();
            $table->timestamp('occurred_at')->nullable()->index();
            $table->foreignId('staff_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->json('metadata')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['channel', 'occurred_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('crm_communications');
    }
};
