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
        Schema::create('roles', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('slug')->unique(); // admin, staff, manager
            $table->enum('role_for', ['admin', 'vendor', 'customer'])->index();
            $table->string('description')->nullable();
            $table->integer('sort_order')->default(0);
            $table->integer('created_by')->nullable(); // who created this role
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            // Removed unique constraint on name due to JSON type
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('roles');
    }
};
