<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sales_documents', function (Blueprint $table): void {
            $table->id();
            $table->string('document_type', 20)->index();
            $table->string('proposal_no')->nullable()->unique();
            $table->string('quotation_no')->nullable()->unique();
            $table->unsignedSmallInteger('revision_no')->default(0);
            $table->foreignId('root_proposal_id')->nullable()->constrained('sales_documents')->nullOnDelete();
            $table->foreignId('root_quotation_id')->nullable()->constrained('sales_documents')->nullOnDelete();
            $table->foreignId('revised_from_id')->nullable()->constrained('sales_documents')->nullOnDelete();
            $table->foreignId('proposal_id')->nullable()->constrained('sales_documents')->nullOnDelete();
            $table->string('customer_type', 20)->default('existing');
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->unsignedBigInteger('lead_id')->nullable()->index();
            $table->string('billing_name');
            $table->string('billing_email')->nullable();
            $table->string('billing_phone', 50)->nullable();
            $table->text('billing_address')->nullable();
            $table->string('reference_no', 120)->nullable();
            $table->string('title')->nullable();
            $table->string('subject')->nullable();
            $table->longText('content')->nullable();
            $table->string('module_key', 50)->nullable();
            $table->string('currency', 10);
            $table->decimal('subtotal', 12, 2)->default(0);
            $table->string('discount_type', 20)->default('fixed');
            $table->decimal('discount_value', 12, 2)->default(0);
            $table->decimal('discount', 12, 2)->default(0);
            $table->string('tax_type', 20)->default('fixed');
            $table->decimal('tax_value', 12, 2)->default(0);
            $table->decimal('tax', 12, 2)->default(0);
            $table->decimal('additional_charge', 12, 2)->default(0);
            $table->decimal('round_off', 12, 2)->default(0);
            $table->decimal('total', 12, 2)->default(0);
            $table->string('status', 20)->default('draft');
            $table->string('superseded_from_status', 20)->nullable();
            $table->date('proposal_date')->nullable();
            $table->date('issue_date')->nullable();
            $table->date('expiry_date')->nullable();
            $table->date('expected_start_date')->nullable();
            $table->date('service_date')->nullable();
            $table->foreignId('converted_quotation_id')->nullable()->constrained('sales_documents')->nullOnDelete();
            $table->foreignId('converted_invoice_id')->nullable()->constrained('invoices')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('accepted_at')->nullable();
            $table->timestamp('rejected_at')->nullable();
            $table->timestamp('converted_at')->nullable();
            $table->timestamp('superseded_at')->nullable();
            $table->text('customer_note')->nullable();
            $table->text('internal_note')->nullable();
            $table->text('terms')->nullable();
            $table->json('currency_snapshot')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['document_type', 'status', 'expiry_date']);
            $table->index(['document_type', 'customer_id', 'status']);
            $table->index(['document_type', 'assigned_to', 'status']);
            $table->index(['document_type', 'created_by', 'status']);
            $table->index(['document_type', 'deleted_at', 'proposal_date', 'id'], 'sales_docs_type_deleted_proposal_idx');
            $table->index(['document_type', 'deleted_at', 'issue_date', 'id'], 'sales_docs_type_deleted_quotation_idx');
            $table->index(['assigned_to', 'deleted_at', 'created_at'], 'sales_docs_staff_period_idx');
        });

        Schema::create('sales_document_items', function (Blueprint $table): void {
            $table->id();
            $table->string('document_type', 20);
            $table->foreignId('sales_document_id')->constrained('sales_documents')->cascadeOnDelete();
            $table->string('source_type', 50)->nullable();
            $table->unsignedBigInteger('source_id')->nullable();
            $table->string('title');
            $table->text('description')->nullable();
            $table->decimal('quantity', 10, 2)->default(1);
            $table->string('unit', 30)->default('Item');
            $table->decimal('unit_price', 12, 2)->default(0);
            $table->string('discount_type', 20)->default('fixed');
            $table->decimal('discount_value', 12, 2)->default(0);
            $table->decimal('discount_amount', 12, 2)->default(0);
            $table->string('tax_type', 20)->default('percentage');
            $table->decimal('tax_value', 12, 2)->default(0);
            $table->decimal('tax_amount', 12, 2)->default(0);
            $table->decimal('total', 12, 2)->default(0);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->index(['sales_document_id', 'sort_order']);
            $table->index(['document_type', 'source_type', 'source_id'], 'sales_doc_items_type_source_idx');
        });
    }

    public function down(): void
    {

        Schema::dropIfExists('sales_document_items');
        Schema::dropIfExists('sales_documents');
    }
};
