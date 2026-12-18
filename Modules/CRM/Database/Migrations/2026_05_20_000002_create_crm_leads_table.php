<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('crm_leads', function (Blueprint $table): void {
            $table->id();
            $table->string('lead_code')->unique();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->string('name')->index();
            $table->string('company_name')->nullable()->index();
            $table->string('email')->nullable()->index();
            $table->string('phone')->nullable()->index();
            $table->string('whatsapp_number')->nullable()->index();
            $table->string('country')->nullable()->index();
            $table->string('state')->nullable()->index();
            $table->string('city')->nullable()->index();
            $table->text('address')->nullable();
            $table->string('source')->nullable()->index();
            $table->string('status')->default('new')->index();
            $table->string('priority')->default('medium')->index();
            $table->string('subject')->nullable();
            $table->text('description')->nullable();
            $table->json('tags')->nullable();
            $table->unsignedTinyInteger('lead_score')->default(0)->index();
            $table->string('quality_rating', 30)->nullable()->index();
            $table->string('interested_module')->nullable()->index();
            $table->decimal('estimated_deal_value', 12, 2)->default(0);
            $table->date('expected_closing_date')->nullable()->index();
            $table->timestamp('last_contacted_at')->nullable()->index();
            $table->json('custom_fields')->nullable();
            $table->timestamp('follow_up_at')->nullable()->index();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('converted_at')->nullable()->index();
            $table->timestamp('lost_at')->nullable()->index();
            $table->string('lost_reason')->nullable();
            $table->text('lost_reason_note')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->json('metadata')->nullable();
            $table->unsignedInteger('sort_order')->default(0);
            $table->string('website', 190)->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['status', 'priority', 'created_at']);
            $table->index(['assigned_to', 'status']);
            $table->index(['interested_module', 'status']);
            $table->index(['expected_closing_date', 'status']);

            $table->index(['status', 'sort_order']);

            $table->index(['assigned_to', 'deleted_at', 'created_at'], 'crm_leads_staff_period_idx');
            $table->index(['created_by', 'deleted_at', 'created_at'], 'crm_leads_creator_period_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('crm_leads');
    }
};
