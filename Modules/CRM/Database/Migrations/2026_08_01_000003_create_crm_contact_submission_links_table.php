<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('crm_contact_submission_links', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('contact_form_submission_id');
            $table->unique('contact_form_submission_id', 'crm_cf_submission_unique');
            $table->foreign('contact_form_submission_id', 'crm_cf_submission_fk')
                ->references('id')
                ->on('contact_form_submissions')
                ->cascadeOnDelete();
            $table->foreignId('lead_id')->nullable()->constrained('crm_leads')->nullOnDelete();
            $table->string('mode', 20)->default('automatic')->index();
            $table->string('action', 20)->nullable()->index();
            $table->string('automation_status', 20)->default('queued')->index();
            $table->unsignedSmallInteger('attempts')->default(0);
            $table->text('last_error')->nullable();
            $table->timestamp('processed_at')->nullable()->index();
            $table->timestamps();

            $table->index(['lead_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('crm_contact_submission_links');
    }
};
