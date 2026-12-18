<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reviews', function (Blueprint $table) {
            $table->id();
            $table->string('module_key', 50)->nullable()->index();
            $table->string('reviewable_type', 50);
            $table->unsignedBigInteger('reviewable_id');
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('name')->nullable();
            $table->string('email')->nullable()->index();
            $table->string('title')->nullable();
            $table->unsignedTinyInteger('rating');
            $table->json('breakdown')->nullable();
            $table->text('comment')->nullable();
            $table->boolean('is_verified')->default(false)->index();
            $table->unsignedInteger('helpful_count')->default(0);
            $table->string('source', 50)->nullable()->index();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->foreignId('replied_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('replied_at')->nullable();
            $table->text('reply')->nullable();
            $table->string('status')->default('pending')->index();
            $table->json('meta')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['reviewable_type', 'reviewable_id', 'status'], 'reviews_lookup_idx');
            $table->index(['module_key', 'status', 'rating'], 'reviews_module_status_rating_idx');
            $table->index(['user_id', 'status'], 'reviews_user_status_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reviews');
    }
};
