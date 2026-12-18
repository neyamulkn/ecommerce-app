<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('code_generators', function (Blueprint $table): void {
            $table->id();
            $table->string('key')->unique();
            $table->string('module')->nullable();
            $table->string('table_name');
            $table->string('column_name');
            $table->string('prefix');
            $table->unsignedTinyInteger('length')->default(6);
            $table->string('strategy', 20)->default('sequence');
            $table->string('date_format', 20)->nullable();
            $table->unsignedBigInteger('last_number')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['module', 'is_active']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('code_generators');
    }
};
