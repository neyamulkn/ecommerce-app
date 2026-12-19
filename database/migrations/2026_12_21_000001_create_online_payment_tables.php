<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('online_payments', function (Blueprint $table): void {
            $table->id();
            $table->string('number', 30)->unique();
            $table->string('gateway', 40);
            $table->string('source_type', 100);
            $table->unsignedBigInteger('source_id');
            // What the customer owes, in the currency of the order.
            $table->decimal('amount', 15, 2);
            $table->string('currency', 3);
            // What the gateway charges, in its own currency.
            $table->decimal('charged_amount', 15, 2);
            $table->string('charged_currency', 3);
            $table->string('status', 20)->default('started');
            $table->string('session_reference', 191)->nullable();
            $table->string('gateway_reference', 191)->nullable();
            $table->string('label', 100)->nullable();
            $table->string('note')->nullable();
            $table->json('response')->nullable();
            $table->foreignId('payment_transaction_id')->nullable()->constrained('payment_transactions')->nullOnDelete();
            $table->timestamp('checked_at')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();

            $table->index(['source_type', 'source_id', 'status'], 'online_payments_source_index');
            $table->index(['status', 'created_at'], 'online_payments_status_index');
            // The same money can never be counted twice.
            $table->unique(['gateway', 'gateway_reference'], 'online_payments_reference_unique');
        });

        Schema::create('online_payment_refunds', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('online_payment_id')->constrained('online_payments')->cascadeOnDelete();
            $table->string('number', 30)->unique();
            $table->decimal('amount', 15, 2);
            $table->decimal('charged_amount', 15, 2);
            $table->string('status', 20)->default('requested');
            $table->string('gateway_reference', 191)->nullable();
            $table->string('reason');
            $table->string('note')->nullable();
            $table->foreignId('payment_transaction_id')->nullable()->constrained('payment_transactions')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('checked_at')->nullable();
            $table->timestamps();

            $table->index(['status', 'checked_at'], 'online_payment_refunds_status_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('online_payment_refunds');
        Schema::dropIfExists('online_payments');
    }
};
