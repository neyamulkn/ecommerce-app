<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('crm_follow_ups', function (Blueprint $table): void {
            $table->id();
            $table->string('follow_up_type')->default('call')->index();
            $table->morphs('related');
            $table->timestamp('follow_up_at')->index();
            $table->text('description')->nullable();
            $table->string('status')->default('pending')->index();
            $table->text('result')->nullable();
            $table->timestamp('completed_at')->nullable()->index();
            $table->timestamp('next_follow_up_at')->nullable()->index();
            $table->timestamp('remind_at')->nullable()->index();
            $table->unsignedSmallInteger('reminder_offset_minutes')->nullable();
            $table->json('reminder_channels')->nullable();
            $table->timestamp('reminder_sent_at')->nullable();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->json('metadata')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['status', 'follow_up_at']);
            $table->index(['related_type', 'related_id', 'status', 'follow_up_at', 'deleted_at'], 'crm_follow_ups_related_timing_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('crm_follow_ups');
    }
};
