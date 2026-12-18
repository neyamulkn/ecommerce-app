<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('currencies', function (Blueprint $table): void {
            $table->id();
            $table->string('code', 3)->unique();
            $table->string('name');
            $table->string('symbol', 12);
            $table->string('symbol_position', 10)->default('before');
            $table->unsignedTinyInteger('decimal_places')->default(2);
            $table->string('decimal_separator', 4)->default('.');
            $table->string('thousand_separator', 4)->default(',');
            $table->boolean('is_base')->default(false);
            $table->string('status', 20)->default('active')->index();
            $table->decimal('exchange_rate', 20, 8)->nullable();
            $table->string('rate_source', 20)->nullable();
            $table->timestamp('rate_updated_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['is_base', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('currencies');
    }
};
