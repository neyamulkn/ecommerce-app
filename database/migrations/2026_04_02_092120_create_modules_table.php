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
        Schema::create('modules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('parent_id')->nullable()->constrained('modules')->nullOnDelete();
            $table->string('slug')->unique(); // e.g. customers, invoices, settings
            $table->string('name');
            $table->string('icon')->nullable(); // icon name
            $table->string('route')->nullable(); // /admin/ecommerce/products
            $table->string('page')->nullable(); // ecommerce/ProductList
            $table->string('sidebar_group', 100)->nullable(); // e.g. "Modules", "Settings"
            $table->enum('module_for', ['admin', 'vendor', 'customer'])->index();
            $table->integer('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->boolean('show_in_sidebar')->default(true);
            $table->boolean('is_custom_item')->default(false); // e.g., custom menu items
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('modules');
    }
};
