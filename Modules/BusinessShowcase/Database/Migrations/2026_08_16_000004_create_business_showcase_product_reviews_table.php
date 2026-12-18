<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('business_showcase_product_reviews', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('product_id')->constrained('business_showcase_products')->cascadeOnDelete();
            $table->string('reviewer_name', 120);
            $table->string('reviewer_email', 180);
            $table->unsignedTinyInteger('rating');
            $table->text('review');
            $table->string('status')->default('pending')->index();
            $table->timestamp('approved_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['product_id', 'status', 'created_at'], 'bs_product_reviews_public_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('business_showcase_product_reviews');
    }
};
