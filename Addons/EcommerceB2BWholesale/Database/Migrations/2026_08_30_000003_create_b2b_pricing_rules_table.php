<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('b2b_pricing_rules', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('audience_type', 30)->default('all_b2b')->index();
            $table->foreignId('customer_group_id')->nullable()->constrained('b2b_customer_groups')->nullOnDelete();
            $table->string('scope_type', 30)->default('all_products')->index();
            $table->foreignId('category_id')->nullable()->constrained('categories')->nullOnDelete();
            $table->string('adjustment_type', 30)->default('percentage');
            $table->json('tiers');
            $table->string('status', 20)->default('active')->index();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['audience_type', 'customer_group_id', 'status'], 'b2b_price_rule_audience_idx');
            $table->index(['scope_type', 'category_id', 'status'], 'b2b_price_rule_scope_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('b2b_pricing_rules');
    }
};
