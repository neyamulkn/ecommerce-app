<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('b2b_customer_groups', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique();
            $table->text('description')->nullable();
            $table->decimal('default_discount', 5, 2)->default(0);
            $table->string('status', 20)->default('active')->index();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->string('assignment_method', 20)->default('manual')->index();
            $table->json('filters')->nullable();
            $table->unsignedInteger('estimated_count')->default(0);
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('b2b_payment_terms', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique();
            $table->unsignedSmallInteger('due_days')->default(0);
            $table->text('description')->nullable();
            $table->string('status', 20)->default('active')->index();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('b2b_customer_profiles', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('customer_id')->unique()->constrained('customers')->cascadeOnDelete();
            $table->foreignId('customer_group_id')->nullable()->constrained('b2b_customer_groups')->nullOnDelete();
            $table->foreignId('payment_term_id')->nullable()->constrained('b2b_payment_terms')->nullOnDelete();
            $table->string('status', 20)->default('active')->index();
            $table->decimal('credit_limit', 14, 2)->default(0);
            $table->timestamp('approved_at')->nullable();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('notes')->nullable();
            $table->json('metadata')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['customer_group_id', 'status']);
            $table->index(['payment_term_id', 'status']);
        });

        $now = now();
        DB::table('b2b_customer_groups')->insert([
            ['name' => 'Retailer', 'slug' => 'retailer', 'description' => 'Small shops and regular business buyers.', 'default_discount' => 0, 'status' => 'active', 'sort_order' => 10, 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Dealer', 'slug' => 'dealer', 'description' => 'Approved dealers with negotiated pricing.', 'default_discount' => 0, 'status' => 'active', 'sort_order' => 20, 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Distributor', 'slug' => 'distributor', 'description' => 'High-volume distribution partners.', 'default_discount' => 0, 'status' => 'active', 'sort_order' => 30, 'created_at' => $now, 'updated_at' => $now],
        ]);

        DB::table('b2b_payment_terms')->insert([
            ['name' => 'Pay now', 'slug' => 'pay-now', 'due_days' => 0, 'description' => 'Payment is required during checkout.', 'status' => 'active', 'sort_order' => 10, 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Net 15', 'slug' => 'net-15', 'due_days' => 15, 'description' => 'Payment is due within 15 days.', 'status' => 'active', 'sort_order' => 20, 'created_at' => $now, 'updated_at' => $now],
            ['name' => 'Net 30', 'slug' => 'net-30', 'due_days' => 30, 'description' => 'Payment is due within 30 days.', 'status' => 'active', 'sort_order' => 30, 'created_at' => $now, 'updated_at' => $now],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('b2b_customer_profiles');
        Schema::dropIfExists('b2b_payment_terms');
        Schema::dropIfExists('b2b_customer_groups');
    }
};
