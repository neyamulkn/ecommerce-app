<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('invoices', function (Blueprint $table) {
            $table->id();
            $table->string('invoice_no')->unique();
            $table->string('source_type', 50)->nullable();
            $table->unsignedBigInteger('source_id')->nullable();
            $table->string('module_key', 50)->nullable()->index();
            $table->unsignedBigInteger('customer_id')->nullable()->index();
            $table->string('billing_name');
            $table->string('billing_email')->nullable();
            $table->string('billing_phone')->nullable();
            $table->text('billing_address')->nullable();
            $table->string('reference_no', 120)->nullable();
            $table->string('currency', 10);
            $table->decimal('subtotal', 12, 2)->default(0);
            $table->decimal('discount', 12, 2)->default(0);
            $table->string('discount_type', 20)->default('fixed');
            $table->decimal('discount_value', 12, 2)->default(0);
            $table->decimal('tax', 12, 2)->default(0);
            $table->string('tax_type', 20)->default('fixed');
            $table->decimal('tax_value', 12, 2)->default(0);
            $table->decimal('service_fee', 12, 2)->default(0);
            $table->decimal('additional_charge', 12, 2)->default(0);
            $table->decimal('round_off', 12, 2)->default(0);
            $table->decimal('total', 12, 2)->default(0);
            $table->decimal('paid_amount', 12, 2)->default(0);
            $table->decimal('due_amount', 12, 2)->default(0);
            $table->string('status', 30)->default('draft')->index();
            $table->string('payment_status', 30)->default('unpaid')->index();
            $table->date('issue_date')->index();
            $table->date('due_date')->nullable()->index();
            $table->timestamp('paid_at')->nullable()->index();
            $table->timestamp('issued_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('issued_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('note')->nullable();
            $table->text('customer_note')->nullable();
            $table->text('internal_note')->nullable();
            $table->text('terms')->nullable();
            $table->json('meta')->nullable();
            $table->json('currency_snapshot')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['module_key', 'payment_status']);
            $table->index(['issue_date', 'payment_status']);
            $table->index(['currency', 'status', 'issue_date'], 'invoices_currency_status_issue_idx');
            $table->index(['currency', 'payment_status', 'due_date'], 'invoices_currency_payment_due_idx');
            $table->index(['source_type', 'source_id']);
        });

        Schema::create('invoice_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('invoice_id')->constrained('invoices')->cascadeOnDelete();
            $table->string('source_item_type', 50)->nullable();
            $table->unsignedBigInteger('source_item_id')->nullable();
            $table->string('module_key', 50)->nullable()->index();
            $table->string('item_type', 50)->nullable()->index();
            $table->string('title');
            $table->text('description')->nullable();
            $table->decimal('quantity', 10, 2)->default(1);
            $table->decimal('unit_price', 12, 2)->default(0);
            $table->decimal('discount', 12, 2)->default(0);
            $table->decimal('tax', 12, 2)->default(0);
            $table->decimal('service_fee', 12, 2)->default(0);
            $table->decimal('total', 12, 2)->default(0);
            $table->unsignedInteger('sort_order')->default(0);
            $table->json('meta')->nullable();
            $table->string('discount_type', 20)->default('fixed');
            $table->decimal('discount_value', 12, 2)->default(0);
            $table->foreignId('expense_id')->nullable()->unique()->constrained('expenses')->restrictOnDelete();
            $table->timestamps();

            $table->index(['invoice_id', 'sort_order']);
            $table->index(['source_item_type', 'source_item_id'], 'invoice_items_source_item_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('invoice_items');
        Schema::dropIfExists('invoices');
    }
};
