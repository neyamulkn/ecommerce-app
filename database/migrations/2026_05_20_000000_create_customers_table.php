<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('customers', function (Blueprint $table): void {
            $table->id();
            $table->string('customer_code')->unique();
            $table->string('customer_type')->default('individual')->index();
            $table->string('first_name')->nullable()->index();
            $table->string('last_name')->nullable()->index();
            $table->string('name')->index();
            $table->string('company_name')->nullable()->index();
            $table->string('contact_person')->nullable();
            $table->string('designation', 100)->nullable();
            $table->string('email')->nullable()->index();
            $table->string('phone')->nullable()->index();
            $table->string('alternate_phone')->nullable();
            $table->string('whatsapp_number')->nullable();
            $table->string('preferred_contact_channel')->nullable()->index();
            $table->string('preferred_language', 20)->nullable()->index();
            $table->string('timezone', 80)->nullable();
            $table->string('website')->nullable();
            $table->text('address')->nullable();
            $table->string('city')->nullable()->index();
            $table->string('state')->nullable()->index();
            $table->string('zip_code')->nullable()->index();
            $table->string('country')->nullable()->index();
            $table->json('contacts')->nullable();
            $table->json('emails')->nullable();
            $table->json('addresses')->nullable();
            $table->json('tags')->nullable();
            $table->string('customer_group')->nullable()->index();
            $table->string('source')->nullable()->index();
            $table->string('status')->default('active')->index();
            $table->string('priority')->default('medium')->index();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('portal_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->boolean('portal_enabled')->default(false)->index();
            $table->date('date_of_birth')->nullable()->index();
            $table->string('company_registration_no')->nullable()->index();
            $table->string('tax_no')->nullable()->index();
            $table->string('agent_license_no')->nullable()->index();
            $table->string('gender', 10)->nullable();
            $table->string('nationality')->nullable();
            $table->string('trade_license_no')->nullable();
            $table->unsignedBigInteger('present_country_id')->nullable();
            $table->string('present_country')->nullable();
            $table->string('present_state')->nullable();
            $table->string('present_district')->nullable();
            $table->string('present_city')->nullable();
            $table->string('present_area')->nullable();
            $table->string('present_postal_code', 30)->nullable();
            $table->text('present_address')->nullable();
            $table->boolean('same_address')->default(true);
            $table->unsignedBigInteger('permanent_country_id')->nullable();
            $table->string('permanent_country')->nullable();
            $table->string('permanent_state')->nullable();
            $table->string('permanent_district')->nullable();
            $table->string('permanent_city')->nullable();
            $table->string('permanent_area')->nullable();
            $table->string('permanent_postal_code', 30)->nullable();
            $table->text('permanent_address')->nullable();
            $table->string('emergency_contact_name')->nullable();
            $table->string('emergency_relationship', 50)->nullable();
            $table->string('emergency_phone', 30)->nullable();
            $table->string('emergency_whatsapp', 30)->nullable();
            $table->text('emergency_address')->nullable();
            $table->text('emergency_notes')->nullable();
            $table->string('national_id', 50)->nullable();
            $table->text('notes')->nullable();
            $table->timestamp('last_activity_at')->nullable()->index();
            $table->timestamp('last_order_at')->nullable()->index();
            $table->decimal('lifetime_value', 12, 2)->default(0);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->json('custom_fields')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['customer_type', 'status', 'created_at']);
            $table->index(['customer_group', 'priority']);
            $table->index(['assigned_to', 'deleted_at', 'created_at'], 'customers_staff_period_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('customers');
    }
};
