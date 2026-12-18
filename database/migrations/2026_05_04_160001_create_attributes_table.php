<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attributes', function (Blueprint $table) {
            $table->id();
            $table->string('module_key')->index();
            $table->string('group_name')->nullable()->index();
            $table->string('name');
            $table->string('slug');
            $table->string('type')->default('text');
            $table->boolean('is_feature')->default(false)->index();
            $table->string('placeholder')->nullable();
            $table->string('default_value')->nullable();
            $table->json('validation_rules')->nullable();
            $table->boolean('is_required')->default(false);
            $table->boolean('is_filterable')->default(false)->index();
            $table->boolean('is_searchable')->default(false)->index();
            $table->boolean('show_in_listing')->default(false);
            $table->boolean('show_in_details')->default(true);
            $table->boolean('status')->default(true)->index();
            $table->integer('sort_order')->default(0);
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['module_key', 'slug']);
            $table->index(['module_key', 'status', 'sort_order']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attributes');
    }
};
