<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payment_transactions', function (Blueprint $table): void {
            $table->id();
            $table->string('payment_no')->unique();
            $table->foreignId('original_payment_id')->nullable()->constrained('payment_transactions')->nullOnDelete(); // for refunds and adjustments
            $table->foreignId('invoice_id')->nullable()->constrained('invoices')->nullOnDelete();
            $table->foreignId('expense_id')->nullable()->constrained('expenses')->nullOnDelete();
            $table->string('source_type', 50)->nullable();
            $table->unsignedBigInteger('source_id')->nullable();
            $table->string('module_key', 50)->nullable()->index();
            $table->unsignedBigInteger('customer_id')->nullable()->index();
            $table->string('type', 30)->default('payment')->index(); // payment, refund, expense, adjustment
            $table->string('direction', 20)->default('credit')->index(); // credit, debit
            $table->decimal('amount', 12, 2);
            $table->string('currency', 10);
            $table->string('method', 50)->nullable()->index();
            $table->string('method_info', 500)->nullable();
            $table->string('status', 30)->default('completed')->index();
            $table->string('reference_no', 120)->nullable();
            $table->string('gateway_transaction_id')->nullable()->index();
            $table->json('gateway_response')->nullable();
            $table->timestamp('paid_at')->nullable()->index();
            $table->foreignId('received_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('note')->nullable();
            $table->json('meta')->nullable();
            $table->timestamps();

            $table->index(['source_type', 'source_id', 'paid_at'], 'payment_transactions_source_paid_at_idx');
            $table->index(['source_type', 'source_id', 'type', 'status'], 'payment_transactions_source_status_idx');
            $table->index(['invoice_id', 'type', 'status'], 'payment_transactions_invoice_status_idx');
            $table->index(['expense_id', 'status'], 'payment_transactions_expense_status_idx');
            $table->index(['original_payment_id', 'type', 'status'], 'payment_transactions_original_type_status_idx');
            $table->index(['customer_id', 'status'], 'payment_transactions_customer_status_idx');
            $table->index(['module_key', 'status'], 'payment_transactions_module_status_idx');
            $table->index(['status', 'paid_at'], 'payment_transactions_status_paid_at_idx');
            $table->index(
                ['currency', 'status', 'type', 'paid_at'],
                'payment_transactions_currency_status_type_paid_idx'
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_transactions');
    }
};
