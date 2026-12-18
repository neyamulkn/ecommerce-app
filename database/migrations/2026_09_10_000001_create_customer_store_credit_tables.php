<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('customer_store_credit_accounts', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('customer_id')->constrained('customers')->cascadeOnDelete();
            $table->string('currency', 10);
            $table->decimal('balance', 14, 2)->default(0);
            $table->timestamps();

            $table->unique(['customer_id', 'currency'], 'store_credit_customer_currency_unique');
        });

        Schema::create('customer_store_credit_transactions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('account_id')->constrained('customer_store_credit_accounts')->cascadeOnDelete();
            $table->string('type', 10)->index();
            $table->decimal('amount', 14, 2);
            $table->decimal('balance_after', 14, 2);
            $table->nullableMorphs('source');
            $table->string('description', 500)->nullable();
            $table->string('idempotency_key', 190)->unique();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->json('meta')->nullable();
            $table->timestamps();

            $table->index(['account_id', 'created_at'], 'store_credit_account_created_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('customer_store_credit_transactions');
        Schema::dropIfExists('customer_store_credit_accounts');
    }
};
