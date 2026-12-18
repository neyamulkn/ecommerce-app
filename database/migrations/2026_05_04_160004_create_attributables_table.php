<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attributables', function (Blueprint $table) {
            $table->id();
            $table->foreignId('attribute_id')->constrained('attributes')->cascadeOnDelete();
            $table->foreignId('attribute_option_id')->nullable()->constrained('attribute_options')->nullOnDelete();
            $table->morphs('attributable');
            $table->string('value')->nullable();
            $table->timestamps();

            $table->index(['attributable_type', 'attributable_id'], 'attributables_morphs_idx');
            $table->index(['attribute_id', 'attributable_type', 'attributable_id'], 'attributables_lookup_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attributables');
    }
};
