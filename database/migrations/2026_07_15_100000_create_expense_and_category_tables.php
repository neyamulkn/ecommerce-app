<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('expense_categories', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique();
            $table->json('applicable_modules')->nullable();
            $table->boolean('requires_source')->default(false);
            $table->boolean('is_quick')->default(false);
            $table->boolean('is_other')->default(false);
            $table->boolean('is_active')->default(true)->index();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->softDeletes();
            $table->timestamps();
        });

        Schema::create('expenses', function (Blueprint $table): void {
            $table->id();
            $table->string('expense_no')->unique();
            $table->string('module_key', 50)->nullable()->index();
            $table->string('source_type', 50)->nullable();
            $table->unsignedBigInteger('source_id')->nullable();
            $table->foreignId('supplier_id')->nullable()->constrained('suppliers')->nullOnDelete();
            $table->string('supplier_name')->nullable();
            $table->string('paid_to')->nullable();
            $table->string('reference_no', 120)->nullable()->index();
            $table->date('expense_date')->index();
            $table->date('due_date')->nullable()->index();
            $table->string('currency', 10);
            $table->decimal('subtotal', 15, 2)->default(0);
            $table->string('discount_type', 20)->default('fixed');
            $table->decimal('discount_value', 15, 2)->default(0);
            $table->decimal('discount_amount', 15, 2)->default(0);
            $table->string('tax_type', 20)->default('fixed');
            $table->decimal('tax_value', 15, 2)->default(0);
            $table->decimal('tax_amount', 15, 2)->default(0);
            $table->decimal('additional_charge', 15, 2)->default(0);
            $table->decimal('round_off', 15, 2)->default(0);
            $table->decimal('total_amount', 15, 2)->default(0);
            $table->decimal('paid_amount', 15, 2)->default(0);
            $table->decimal('due_amount', 15, 2)->default(0);
            $table->string('status', 30)->default('draft')->index();
            $table->string('payment_status', 30)->default('unpaid')->index();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('internal_note')->nullable();
            $table->json('meta')->nullable();
            $table->softDeletes();
            $table->foreignId('customer_id')->nullable()->index()->constrained('customers')->nullOnDelete();
            $table->boolean('is_billable')->default(false);
            $table->decimal('charge_amount', 15, 2)->nullable();
            $table->timestamps();

            $table->index(['module_key', 'expense_date']);
            $table->index(['source_type', 'source_id'], 'expenses_source_index');
            $table->index(['status', 'payment_status']);
            $table->index(['currency', 'status', 'expense_date'], 'expenses_currency_status_date_idx');
            $table->index(['currency', 'payment_status', 'due_date'], 'expenses_currency_payment_due_idx');
            $table->index(['created_by', 'expense_date']);
        });

        Schema::create('expense_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('expense_id')->constrained('expenses')->cascadeOnDelete();
            $table->foreignId('category_id')->nullable()->constrained('expense_categories')->restrictOnDelete();
            $table->string('item_name');
            $table->text('description')->nullable();
            $table->decimal('quantity', 12, 2)->default(1);
            $table->decimal('unit_price', 15, 2)->default(0);
            $table->decimal('total_amount', 15, 2)->default(0);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->index(['category_id', 'expense_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('expense_items');
        Schema::dropIfExists('expenses');
        Schema::dropIfExists('expense_categories');
    }
};
