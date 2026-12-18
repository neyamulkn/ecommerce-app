<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('crm_pipeline_stages', function (Blueprint $table): void {
            $table->id();
            $table->string('entity_type')->index();
            $table->string('key')->index();
            $table->string('name');
            $table->string('color')->nullable();
            $table->boolean('is_default')->default(false)->index();
            $table->boolean('is_won')->default(false)->index();
            $table->boolean('is_lost')->default(false)->index();
            $table->unsignedInteger('sort_order')->default(0)->index();
            $table->json('metadata')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['entity_type', 'key']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('crm_pipeline_stages');
    }
};
