<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('ocr_scans')) {
            return;
        }

        Schema::create('ocr_scans', function (Blueprint $table): void {
            $table->id();
            $table->string('module_name');
            $table->string('document_type');
            $table->string('reference_type')->nullable();
            $table->unsignedBigInteger('reference_id')->nullable();
            $table->string('file_path');
            $table->string('provider')->default('tesseract');
            $table->string('language')->default('eng');
            $table->string('status')->default('pending');
            $table->unsignedTinyInteger('confidence')->nullable();
            $table->longText('raw_text')->nullable();
            $table->json('parsed_data')->nullable();
            $table->json('reviewed_data')->nullable();
            $table->text('error_message')->nullable();
            $table->unsignedBigInteger('reviewed_by')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamps();

            $table->index(['module_name', 'document_type']);
            $table->index(['reference_type', 'reference_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ocr_scans');
    }
};
