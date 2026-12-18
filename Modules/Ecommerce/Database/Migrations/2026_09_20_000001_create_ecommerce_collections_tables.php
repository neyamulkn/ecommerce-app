<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('ecommerce_products', 'collection')) {
            Schema::table('ecommerce_products', function (Blueprint $table): void {
                $table->dropColumn('collection');
            });
        }

        Schema::create('ecommerce_collections', function (Blueprint $table): void {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique();
            $table->text('description')->nullable();
            $table->json('image')->nullable();
            $table->string('mode', 20)->default('manual')->index();
            $table->string('visibility', 20)->default('public')->index();
            $table->string('status', 20)->default('active')->index();
            $table->json('rules')->nullable();
            $table->unsignedInteger('sort_order')->default(0)->index();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['status', 'visibility']);
            $table->index(['mode', 'status']);
        });

        Schema::create('ecommerce_collection_product', function (Blueprint $table): void {
            $table->foreignId('collection_id')->constrained('ecommerce_collections')->cascadeOnDelete();
            $table->foreignId('product_id')->constrained('ecommerce_products')->cascadeOnDelete();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
            $table->primary(['collection_id', 'product_id']);
            $table->index(['product_id', 'sort_order']);
            $table->index(['collection_id', 'sort_order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ecommerce_collection_product');
        Schema::dropIfExists('ecommerce_collections');
    }
};
