<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('seller_subscription_plans', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique();
            $table->text('description')->nullable();
            $table->string('billing_interval', 20)->default('monthly');
            $table->decimal('price', 14, 2)->default(0);
            $table->string('currency', 10);
            $table->string('commission_behavior', 20)->default('normal');
            $table->decimal('commission_value', 7, 4)->nullable();
            $table->unsignedInteger('trial_days')->default(0);
            $table->string('status', 20)->default('active');
            $table->unsignedInteger('sort_order')->default(0);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->softDeletes();
            $table->timestamps();

            $table->index(['status', 'sort_order', 'id'], 'seller_subscription_plan_list');
        });

        Schema::create('seller_subscription_plan_entitlements', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('plan_id')->constrained('seller_subscription_plans')->cascadeOnDelete();
            $table->string('feature_key', 80);
            $table->string('value_type', 20);
            $table->string('value')->nullable();
            $table->timestamps();

            $table->unique(['plan_id', 'feature_key'], 'seller_plan_entitlement_unique');
            $table->index(['feature_key', 'plan_id'], 'seller_plan_entitlement_lookup');
        });

        Schema::create('seller_subscriptions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('seller_id')->constrained('sellers')->restrictOnDelete();
            $table->foreignId('plan_id')->constrained('seller_subscription_plans')->restrictOnDelete();
            $table->string('status', 20)->default('active');
            $table->timestamp('starts_at');
            $table->timestamp('trial_ends_at')->nullable();
            $table->timestamp('current_period_starts_at');
            $table->timestamp('current_period_ends_at')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamp('ends_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['seller_id', 'status', 'current_period_ends_at', 'id'], 'seller_subscription_active_lookup');
            $table->index(['plan_id', 'status', 'id'], 'seller_subscription_plan_lookup');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('seller_subscriptions');
        Schema::dropIfExists('seller_subscription_plan_entitlements');
        Schema::dropIfExists('seller_subscription_plans');
    }
};
