<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('ocr_settings')) {
            return;
        }

        Schema::create('ocr_settings', function (Blueprint $table): void {
            $table->id();
            $table->string('provider')->default('tesseract');
            $table->boolean('enabled')->default(true);
            $table->string('tesseract_path')->default('tesseract');
            $table->string('language')->default('eng');
            $table->unsignedTinyInteger('confidence_threshold')->default(80);
            $table->boolean('manual_review_required')->default(true);
            $table->boolean('auto_fill_enabled')->default(true);
            $table->boolean('store_raw_text')->default(true);
            $table->boolean('store_ocr_logs')->default(true);
            $table->string('status')->default('active');
            $table->json('enabled_document_types')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ocr_settings');
    }
};
