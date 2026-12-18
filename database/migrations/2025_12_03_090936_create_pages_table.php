<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('pages', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('slug');
            $table->string('type')->default('custom'); // custom, home, about, contact
            $table->string('display_type')->default('static'); // builder, static, module, redirect to another URL
            $table->string('template')->nullable(); // default, full-width, sidebar-left, sidebar-right
            $table->string('module_type')->nullable(); // blog, product
            $table->string('redirect_url')->nullable();
            $table->boolean('is_home')->default(false);
            $table->timestamp('published_at')->nullable();
            $table->uuid('render_version')->nullable();
            $table->integer('status')->nullable()->default(1);
            $table->boolean('is_system')->default(false);
            $table->timestamps();

            $table->index('slug', 'pages_slug_index');
            $table->index('is_home', 'pages_is_home_index');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('pages');
    }
};
