<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ecommerce_coupons', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 64)->unique();
            $table->string('name')->index();
            $table->string('created_by_type', 20)->default('admin');
            $table->unsignedBigInteger('created_by_id')->nullable();
            $table->string('type', 24);
            $table->string('currency', 3);
            $table->decimal('value', 14, 2)->default(0);
            $table->decimal('minimum_purchase', 14, 2)->default(0);
            $table->decimal('maximum_discount', 14, 2)->nullable();
            $table->string('applies_to', 24)->default('all')->index();
            $table->string('customer_scope', 24)->default('all')->index();
            $table->unsignedInteger('usage_limit')->nullable();
            $table->unsignedInteger('uses_per_customer')->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('ends_at')->nullable();
            $table->json('conditions')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['created_by_type', 'created_by_id', 'is_active', 'id'], 'ecommerce_coupon_owner_lookup');
        });
        Schema::create('ecommerce_coupon_targets', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('coupon_id')->constrained('ecommerce_coupons')->cascadeOnDelete();
            $table->string('target_type', 32);
            $table->unsignedBigInteger('target_id');
            $table->boolean('is_exclusion')->default(false);
            $table->timestamps();
            $table->unique(
                ['coupon_id', 'target_type', 'target_id', 'is_exclusion'],
                'ecommerce_coupon_target_unique',
            );
            $table->index(
                ['target_type', 'target_id', 'is_exclusion'],
                'ecommerce_coupon_target_lookup',
            );
        });
        Schema::create('ecommerce_coupon_usages', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('coupon_id')->constrained('ecommerce_coupons')->restrictOnDelete();
            $table->foreignId('order_id')->unique()->constrained('ecommerce_orders')->restrictOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->decimal('amount', 14, 2);
            $table->timestamp('released_at')->nullable();
            $table->timestamps();
            $table->index(['coupon_id', 'customer_id', 'released_at'], 'ecommerce_coupon_customer_usage');
            $table->index(['coupon_id', 'released_at'], 'ecommerce_coupon_active_usage');
        });
        Schema::table('ecommerce_checkout_sessions', function (Blueprint $table): void {
            $table->string('coupon_code', 64)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('ecommerce_checkout_sessions', fn (Blueprint $table) => $table->dropColumn('coupon_code'));
        Schema::dropIfExists('ecommerce_coupon_usages');
        Schema::dropIfExists('ecommerce_coupon_targets');
        Schema::dropIfExists('ecommerce_coupons');
    }
};
