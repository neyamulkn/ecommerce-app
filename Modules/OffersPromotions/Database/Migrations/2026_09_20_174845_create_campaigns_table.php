<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('offers', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique();
            $table->string('benefit_type', 40);
            $table->string('sale_mode', 20)->default('standard');
            $table->string('created_by_type', 20)->default('admin');
            $table->unsignedBigInteger('created_by_id')->nullable();
            $table->string('status', 20)->default('draft');
            $table->text('description')->nullable();
            $table->string('discount_type', 20)->default('percentage');
            $table->decimal('discount_value', 15, 2)->default(0);
            $table->decimal('minimum_purchase', 15, 2)->default(0);
            $table->decimal('maximum_discount', 15, 2)->nullable();
            $table->timestamp('starts_at');
            $table->timestamp('ends_at')->nullable();
            $table->unsignedInteger('priority')->default(100);
            $table->boolean('allow_coupons')->default(false);
            $table->boolean('seller_participation')->default(false);
            $table->boolean('approval_required')->default(false);
            $table->json('settings')->nullable();
            $table->string('product_scope', 24)->default('all')->index();
            $table->string('customer_scope', 24)->default('everyone')->index();
            $table->json('eligibility_rules')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['benefit_type', 'sale_mode', 'status', 'priority', 'id'], 'offers_admin_list_index');
            $table->index(['created_by_type', 'created_by_id', 'status', 'id'], 'offers_owner_lookup_index');
            $table->index(['status', 'benefit_type', 'starts_at', 'ends_at'], 'offers_active_lookup_index');
            $table->index(
                ['customer_scope', 'status', 'benefit_type', 'priority', 'id'],
                'offers_storefront_list_index',
            );
            $table->index(
                ['customer_scope', 'status', 'priority', 'id'],
                'offers_storefront_priority_index',
            );
            $table->index('name', 'offers_name_search_index');
        });

        Schema::create('offer_conditions', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('offer_id')->constrained('offers')->cascadeOnDelete();
            $table->string('type', 40);
            $table->string('operator', 12)->default('>=');
            $table->decimal('value', 15, 2)->nullable();
            $table->json('configuration')->nullable();
            $table->timestamps();

            $table->index(['offer_id', 'type'], 'offer_conditions_type_lookup');
        });

        Schema::create('offer_benefits', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('offer_id')->constrained('offers')->cascadeOnDelete();
            $table->string('type', 40);
            $table->decimal('value', 15, 2)->nullable();
            $table->decimal('min_value', 15, 2)->nullable();
            $table->decimal('max_value', 15, 2)->nullable();
            $table->boolean('seller_can_set_value')->default(false);
            $table->json('configuration')->nullable();
            $table->timestamps();

            $table->index(['offer_id', 'type'], 'offer_benefits_type_lookup');
        });

        Schema::create('offer_targets', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('offer_id')->constrained('offers')->cascadeOnDelete();
            $table->string('scope', 20);
            $table->string('target_type', 32);
            $table->unsignedBigInteger('target_id');
            $table->boolean('is_exclusion')->default(false);
            $table->timestamps();

            $table->unique(
                ['offer_id', 'scope', 'target_type', 'target_id', 'is_exclusion'],
                'offer_target_unique',
            );
            $table->index(
                ['scope', 'target_type', 'target_id', 'is_exclusion'],
                'offer_target_lookup',
            );
        });

        Schema::create('offer_usages', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('offer_id')->constrained('offers')->cascadeOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->string('source_type', 40);
            $table->unsignedBigInteger('source_id');
            $table->unsignedInteger('quantity')->default(1);
            $table->decimal('discount_amount', 15, 2)->default(0);
            $table->json('metadata')->nullable();
            $table->timestamp('released_at')->nullable();
            $table->timestamps();

            $table->unique(['offer_id', 'source_type', 'source_id'], 'offer_usage_source_unique');
            $table->index(
                ['source_type', 'source_id', 'released_at'],
                'offer_usage_source_lookup',
            );
            $table->index(['offer_id', 'released_at'], 'offer_usage_active_index');
            $table->index(['offer_id', 'customer_id', 'released_at'], 'offer_usage_customer_index');
        });

    }

    public function down(): void
    {
        Schema::dropIfExists('offer_usages');
        Schema::dropIfExists('offer_targets');
        Schema::dropIfExists('offer_benefits');
        Schema::dropIfExists('offer_conditions');
        Schema::dropIfExists('offers');
    }
};
