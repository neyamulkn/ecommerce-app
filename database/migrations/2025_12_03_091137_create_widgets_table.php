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
        Schema::create('widgets', function (Blueprint $table) {
            $table->id();
            $table->string('widget')->comment('slider');
            $table->string('type')->comment('Slider');
            $table->json('content')->comment('title: Write title');
            $table->json('settings')->comment('bgColor: #f3f3f3, padding: 20px');
            $table->boolean('is_static')->default(true);
            $table->integer('sort_order')->default(0);
            $table->integer('status')->default(1)->comment('0: Inactive, 1: Active');
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('widgets');
    }
};
