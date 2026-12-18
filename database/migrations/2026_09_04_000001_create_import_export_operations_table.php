<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('import_export_operations', function (Blueprint $table): void {
            $table->id();
            $table->string('resource')->index();
            $table->string('type', 20)->index();
            $table->string('status', 32)->default('queued')->index();
            $table->string('processing_driver', 20)->nullable()->index();
            $table->string('format', 20)->nullable();
            $table->string('original_filename')->nullable();
            $table->string('input_path')->nullable();
            $table->string('output_path')->nullable();
            $table->json('options')->nullable();
            $table->json('summary')->nullable();
            $table->unsignedInteger('progress_total')->default(0);
            $table->unsignedInteger('progress_processed')->default(0);
            $table->text('error_message')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->index(['resource', 'type', 'created_at']);
            $table->index(['created_by', 'status']);
            $table->index(['status', 'updated_at']);
            $table->index('completed_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('import_export_operations');
    }
};
