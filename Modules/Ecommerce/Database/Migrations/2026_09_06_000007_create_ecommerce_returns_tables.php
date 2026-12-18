<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ecommerce_returns', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('order_id')->constrained('ecommerce_orders')->cascadeOnDelete();
            $table->string('return_number', 50)->unique();
            $table->string('status', 30)->default('requested')->index();
            $table->string('reason', 100);
            $table->text('customer_note')->nullable();
            $table->text('admin_note')->nullable();
            $table->decimal('requested_refund_amount', 14, 2)->default(0);
            $table->decimal('refunded_amount', 14, 2)->default(0);
            $table->foreignId('requested_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('received_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('completed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('requested_at');
            $table->timestamp('approved_at')->nullable();
            $table->timestamp('received_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->index(['order_id', 'status']);
        });

        Schema::create('ecommerce_return_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('return_id')->constrained('ecommerce_returns')->cascadeOnDelete();
            $table->foreignId('order_item_id')->constrained('ecommerce_order_items')->cascadeOnDelete();
            $table->unsignedInteger('quantity');
            $table->decimal('refund_amount', 14, 2)->default(0);
            $table->string('condition', 30)->nullable();
            $table->boolean('restock')->default(false);
            $table->timestamp('restocked_at')->nullable();
            $table->timestamps();

            $table->unique(['return_id', 'order_item_id']);
            $table->index('order_item_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ecommerce_return_items');
        Schema::dropIfExists('ecommerce_returns');
    }
};
