<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('b2b_wholesale_applications', function (Blueprint $table): void {
            $table->id();
            $table->string('application_number')->unique();
            $table->foreignId('customer_id')->constrained('customers')->cascadeOnDelete();
            $table->foreignId('requested_group_id')->nullable()->constrained('b2b_customer_groups')->nullOnDelete();
            $table->foreignId('approved_profile_id')->nullable()->constrained('b2b_customer_profiles')->nullOnDelete();
            $table->string('company_name');
            $table->string('business_type', 40)->index();
            $table->string('company_registration_no')->nullable();
            $table->string('trade_license_no')->nullable();
            $table->string('tax_no')->nullable();
            $table->string('website')->nullable();
            $table->unsignedBigInteger('country_id')->nullable();
            $table->string('country')->nullable();
            $table->string('state')->nullable();
            $table->string('city')->nullable();
            $table->text('address')->nullable();
            $table->decimal('expected_monthly_purchase', 14, 2)->nullable();
            $table->text('business_details')->nullable();
            $table->string('status', 30)->default('pending')->index();
            $table->text('review_note')->nullable();
            $table->timestamp('submitted_at')->nullable()->index();
            $table->timestamp('reviewed_at')->nullable();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->json('metadata')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['customer_id', 'status']);
        });

        Schema::create('b2b_wholesale_application_documents', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('application_id')->constrained('b2b_wholesale_applications')->cascadeOnDelete();
            $table->string('document_type', 40);
            $table->string('disk', 30)->default('local');
            $table->string('path');
            $table->string('file_name');
            $table->string('mime_type', 100)->nullable();
            $table->unsignedBigInteger('file_size')->default(0);
            $table->timestamps();
            $table->index(['application_id', 'document_type'], 'b2b_app_docs_app_type_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('b2b_wholesale_application_documents');
        Schema::dropIfExists('b2b_wholesale_applications');
    }
};
