<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('faqs', function (Blueprint $table) {
            $table->id();
            $table->string('module_key', 50)->nullable()->index();
            $table->nullableMorphs('faqable');
            $table->string('category')->nullable()->index();
            $table->string('locale', 10)->default('en')->index();
            $table->string('question');
            $table->text('answer');
            $table->integer('sort_order')->default(0);
            $table->boolean('is_featured')->default(false)->index();
            $table->boolean('status')->default(true)->index();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->json('meta')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['module_key', 'status', 'sort_order'], 'faqs_module_status_sort_idx');
            $table->index(['faqable_type', 'faqable_id', 'status', 'sort_order'], 'faqs_lookup_idx');
            $table->index(['faqable_type', 'faqable_id', 'category', 'status'], 'faqs_category_lookup_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('faqs');
    }
};
